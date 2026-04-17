"""
Gruveon Sense — AI service endpoints for schema analysis and data intelligence.
Phase 2: Schema analysis (table/column descriptions, date column detection).
Phase 5: Auto dashboard generation.
Phase 6: AI chat (RAG), insight generation, suggested questions.
Phase 8: PDF export.
"""
import json
import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()


# ─── Request / Response Models ────────────────────────────────────────────────

class SenseColumn(BaseModel):
    name: str
    display_name: Optional[str] = None
    data_type: str
    sample_values: List[Any] = []


class SenseTable(BaseModel):
    name: str
    display_name: Optional[str] = None
    columns: List[SenseColumn] = []


class SenseAnalyzeSchemaRequest(BaseModel):
    schema: List[SenseTable]
    project_id: Optional[str] = None
    connector_type: Optional[str] = None


class SenseEnrichedColumn(BaseModel):
    name: str
    description: str


class SenseEnrichedTable(BaseModel):
    name: str
    description: str
    date_col: Optional[str] = None
    category: str  # entity | event | metric | lookup
    columns: List[SenseEnrichedColumn] = []


class SenseAnalyzeSchemaResponse(BaseModel):
    tables: List[SenseEnrichedTable]


# ─── Schema Analysis ──────────────────────────────────────────────────────────

@router.post("/analyze-schema", response_model=SenseAnalyzeSchemaResponse)
async def sense_analyze_schema(request: SenseAnalyzeSchemaRequest):
    """
    Given table names + columns + sample values, return AI-enriched descriptions:
    - Table description (what it represents)
    - Detected date column (for time-series charts)
    - Semantic category (entity / event / metric / lookup)
    - Per-column descriptions
    """
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        # Graceful fallback: return heuristic descriptions without LLM
        return _heuristic_schema_enrichment(request.schema)

    model = settings.openai_chat_model or "gpt-4o-mini"

    schema_json = json.dumps(
        [
            {
                "name": t.name,
                "display_name": t.display_name or t.name,
                "columns": [
                    {
                        "name": c.name,
                        "data_type": c.data_type,
                        "sample_values": c.sample_values[:3],
                    }
                    for c in t.columns
                ],
            }
            for t in request.schema
        ],
        indent=2,
    )

    prompt = f"""You are analyzing a database schema from an external data system.

Tables and columns:
{schema_json}

For each table, provide:
1. A concise description (1-2 sentences) of what this table represents
2. The most likely date/timestamp column name for time-series analysis (null if none)
3. A semantic category: "entity" (core business object), "event" (activity/log), "metric" (aggregated numbers), or "lookup" (reference data)
4. For each column, a brief description (under 10 words) of what it stores

Return ONLY valid JSON in this exact format:
{{
  "tables": [
    {{
      "name": "<table_name>",
      "description": "<1-2 sentence description>",
      "date_col": "<column_name or null>",
      "category": "<entity|event|metric|lookup>",
      "columns": [
        {{ "name": "<column_name>", "description": "<brief description>" }}
      ]
    }}
  ]
}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client,
            model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1,
            max_tokens=2000,
            response_format={"type": "json_object"},
        )
        data = json.loads(result)
        return SenseAnalyzeSchemaResponse(
            tables=[SenseEnrichedTable(**t) for t in data.get("tables", [])]
        )
    except Exception as e:
        logger.warning(f"[Sense] Schema AI enrichment failed: {e}")
        return _heuristic_schema_enrichment(request.schema)


# ─── Relationship Detection ───────────────────────────────────────────────────

class RelationshipColumn(BaseModel):
    id: str
    name: str
    data_type: str
    is_pk: bool = False
    is_fk: bool = False


class RelationshipTable(BaseModel):
    table_id: str
    name: str
    display_name: Optional[str] = None
    columns: List[RelationshipColumn] = []


class ExistingRelationship(BaseModel):
    from_: str
    to: str


class DetectRelationshipsRequest(BaseModel):
    schema: List[RelationshipTable]
    existing_relationships: List[Dict[str, str]] = []


class DetectedRelationship(BaseModel):
    from_table: str
    from_column: str
    to_table: str
    to_column: str
    confidence: float
    reasoning: Optional[str] = None


class DetectRelationshipsResponse(BaseModel):
    relationships: List[DetectedRelationship]


@router.post("/detect-relationships", response_model=DetectRelationshipsResponse)
async def sense_detect_relationships(request: DetectRelationshipsRequest):
    """
    AI-assisted FK relationship detection for non-obvious column names.
    E.g., 'reporter', 'assigned_to', 'owner' → users.id
    """
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        return DetectRelationshipsResponse(relationships=[])

    model = settings.openai_chat_model or "gpt-4o-mini"

    schema_json = json.dumps(
        [
            {
                "table": t.name,
                "columns": [{"name": c.name, "type": c.data_type, "is_pk": c.is_pk, "is_fk": c.is_fk} for c in t.columns],
            }
            for t in request.schema
        ],
        indent=2,
    )
    existing_json = json.dumps(request.existing_relationships, indent=2)

    prompt = f"""You are analyzing a database schema to detect foreign key relationships between tables.

Schema:
{schema_json}

Already detected relationships (skip these):
{existing_json}

Find columns that reference another table's primary key, even with non-standard names like:
- 'reporter', 'assignee', 'owner', 'created_by', 'updated_by', 'managed_by' → often references users/staff
- 'parent', 'parent_id' → self-referential or parent entity
- 'category', 'category_id' → references a categories table
- Any column whose name matches a table name without the _id suffix

Only include suggestions with confidence > 0.7. Skip columns already in the existing_relationships list.

Return ONLY valid JSON:
{{
  "relationships": [
    {{
      "from_table": "activities",
      "from_column": "assigned_to",
      "to_table": "users",
      "to_column": "id",
      "confidence": 0.85,
      "reasoning": "assigned_to typically references a user record"
    }}
  ]
}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client,
            model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1,
            max_tokens=1000,
            response_format={"type": "json_object"},
        )
        data = json.loads(result)
        relationships = [
            DetectedRelationship(**r)
            for r in data.get("relationships", [])
            if r.get("confidence", 0) >= 0.7
        ]
        return DetectRelationshipsResponse(relationships=relationships)
    except Exception as e:
        logger.warning(f"[Sense] Relationship detection AI failed: {e}")
        return DetectRelationshipsResponse(relationships=[])


def _heuristic_schema_enrichment(tables: List[SenseTable]) -> SenseAnalyzeSchemaResponse:
    """Fallback: rule-based schema enrichment without LLM."""
    date_keywords = {"date", "time", "created", "updated", "at", "timestamp", "modified"}
    entity_keywords = {"account", "contact", "user", "customer", "product", "order", "invoice"}
    event_keywords = {"log", "event", "activity", "history", "audit", "transaction"}
    metric_keywords = {"metric", "stat", "count", "score", "summary", "aggregate"}

    enriched = []
    for table in tables:
        name_lower = table.name.lower()

        # Category detection
        if any(k in name_lower for k in entity_keywords):
            category = "entity"
        elif any(k in name_lower for k in event_keywords):
            category = "event"
        elif any(k in name_lower for k in metric_keywords):
            category = "metric"
        else:
            category = "entity"

        # Date column detection
        date_col = None
        for col in table.columns:
            col_lower = col.name.lower()
            if col.data_type == "date" or any(k in col_lower for k in date_keywords):
                date_col = col.name
                break

        # Column descriptions (heuristic)
        col_descriptions = []
        for col in table.columns:
            col_lower = col.name.lower()
            if col_lower in {"id", "_id"}:
                desc = "Unique identifier"
            elif col_lower.endswith("_id"):
                ref = col_lower.replace("_id", "").replace("_", " ")
                desc = f"Reference to {ref}"
            elif any(k in col_lower for k in date_keywords):
                desc = "Date/time value"
            elif col_lower in {"name", "title", "label"}:
                desc = "Display name"
            elif col_lower in {"status", "state"}:
                desc = "Current status"
            elif col_lower in {"email"}:
                desc = "Email address"
            elif col_lower in {"phone", "mobile"}:
                desc = "Phone number"
            elif col.data_type == "number":
                desc = "Numeric value"
            elif col.data_type == "boolean":
                desc = "Boolean flag"
            else:
                desc = col.display_name or col.name.replace("_", " ").title()
            col_descriptions.append(SenseEnrichedColumn(name=col.name, description=desc))

        enriched.append(SenseEnrichedTable(
            name=table.name,
            description=f"Data table containing {table.display_name or table.name.replace('_', ' ')} records.",
            date_col=date_col,
            category=category,
            columns=col_descriptions,
        ))

    return SenseAnalyzeSchemaResponse(tables=enriched)


# ─── Phase 5: Auto Dashboard Generation ──────────────────────────────────────

class DashboardColumn(BaseModel):
    name: str
    display_name: Optional[str] = None
    data_type: str
    description: Optional[str] = None
    is_primary_key: Optional[int] = 0


class DashboardTable(BaseModel):
    name: str
    display_name: Optional[str] = None
    description: Optional[str] = None
    row_count: Optional[int] = 0
    date_col: Optional[str] = None
    category: Optional[str] = "entity"
    columns: List[DashboardColumn] = []


class DashboardRelationship(BaseModel):
    from_table: Optional[str] = None
    from_col: Optional[str] = None
    to_table: Optional[str] = None
    to_col: Optional[str] = None


class DashboardGenerationRequest(BaseModel):
    project_name: str
    connector_name: str
    tables: List[DashboardTable] = []
    relationships: List[Dict[str, Any]] = []
    sample_data: Dict[str, List[Dict[str, Any]]] = {}


def _parse_json_from_text(text: str) -> Dict[str, Any]:
    """Extract JSON from LLM response (handles markdown code blocks)."""
    import re
    # Try direct parse first
    try:
        return json.loads(text)
    except Exception:
        pass
    # Try extracting from ```json ... ``` block
    m = re.search(r'```(?:json)?\s*([\s\S]+?)\s*```', text)
    if m:
        try:
            return json.loads(m.group(1))
        except Exception:
            pass
    # Try finding first { ... } block
    m2 = re.search(r'\{[\s\S]+\}', text)
    if m2:
        try:
            return json.loads(m2.group(0))
        except Exception:
            pass
    return {}


@router.post("/generate-dashboard")
async def sense_generate_dashboard(request: DashboardGenerationRequest):
    """Generate a dashboard spec from schema + sample data."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        # Minimal fallback dashboard
        return _fallback_dashboard(request)

    model = settings.openai_chat_model or "gpt-4o-mini"

    tables_summary = json.dumps([{
        "name": t.name,
        "display_name": t.display_name or t.name,
        "description": t.description or "",
        "row_count": t.row_count or 0,
        "date_col": t.date_col,
        "category": t.category or "entity",
        "columns": [{"name": c.name, "display_name": c.display_name, "data_type": c.data_type} for c in t.columns[:15]],
    } for t in request.tables[:8]], indent=2)

    relationships_summary = json.dumps(request.relationships[:10], indent=2)

    sample_summary = json.dumps(
        {k: v[:3] for k, v in list(request.sample_data.items())[:5]},
        indent=2, default=str
    )

    prompt = f"""You are building an executive intelligence dashboard for "{request.project_name}".
Data source: {request.connector_name}

Tables:
{tables_summary}

Relationships:
{relationships_summary}

Sample data:
{sample_summary}

Design a deep, executive dashboard with 12-18 components (use the higher end when data supports it). Rules:
1. Start with 4-6 KPI tiles (count, sum, avg of key fields)
2. Include 2-4 time-series charts if any table has a date_col
3. Include 3-5 distribution / comparison charts (bar, pie, area)
4. Include 1-2 data tables showing important records
5. Include 2-3 AI insight / summary text blocks
6. Use relationships to include cross-table business views, not only single-table metrics.
7. Grid is 12 columns. x: 0-11, y starts at 0. KPIs: w=3,h=2. Charts: w=6,h=4. Tables: w=12,h=5. Insights: w=12,h=2. Dividers: w=12,h=1.
8. For config, use real column names from the schema above.
9. Also return top dashboard filters as "suggested_filters": 2-6 useful categorical filters (department, location, status, team, etc.) from real columns.
10. NEVER use id-like fields for components or filters unless user explicitly asks. Avoid columns like id, *_id, *Id, uuid, guid, identifier, primary/foreign key. Prefer business dimensions (department, location, status, category, team, role, date buckets).

Return ONLY valid JSON:
{{
  "dashboard_name": "...",
  "description": "...",
  "suggested_filters": [
    {{ "table_name": "...", "column": "...", "label": "..." }}
  ],
  "components": [
    {{
      "type": "kpi|chart_line|chart_bar|chart_pie|chart_area|table|insight|summary|divider",
      "title": "...",
      "x": 0, "y": 0, "w": 3, "h": 2,
      "config": {{
        "table_name": "...",
        "column": "...",
        "aggregation": "count|sum|avg|max|min",
        "group_by": "...",
        "date_col": "...",
        "limit": 10
      }},
      "prompt": "..."
    }}
  ]
}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client,
            model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            max_tokens=4000,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)
        return data if data.get("components") else _fallback_dashboard(request)
    except Exception as e:
        logger.warning(f"[Sense] Dashboard generation failed: {e}")
        return _fallback_dashboard(request)


def _fallback_dashboard(request: DashboardGenerationRequest) -> Dict[str, Any]:
    """Generate a minimal fallback dashboard without LLM."""
    components = []
    y = 0
    for i, t in enumerate(request.tables[:4]):
        components.append({
            "type": "kpi",
            "title": f"Total {t.display_name or t.name}",
            "x": (i % 4) * 3, "y": y,
            "w": 3, "h": 2,
            "config": {"table_name": t.name, "aggregation": "count"},
            "prompt": f"Total record count for {t.name}",
        })
    y = 2
    if request.tables:
        first = request.tables[0]
        components.append({
            "type": "table",
            "title": f"{first.display_name or first.name} Records",
            "x": 0, "y": y,
            "w": 12, "h": 5,
            "config": {"table_name": first.name, "limit": 20},
            "prompt": f"Recent records from {first.name}",
        })
    return {
        "dashboard_name": f"{request.project_name} Overview",
        "description": f"Auto-generated overview dashboard for {request.connector_name}",
        "components": components,
    }


# ─── Phase 5b: AI Component Config from Natural Language ──────────────────────

@router.post("/generate-component-config")
async def sense_generate_component_config(request: Dict[str, Any]):
    """Given a natural language prompt + schema, generate component type + config.
    Returns config on success, or error + suggestions on failure."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        return {
            "error": "No LLM configured. Please add an OpenAI API key in Settings → LLM Connector.",
            "suggestions": [
                "Go to Settings → LLM Connector and add your OpenAI API key",
                "Or set OPENAI_API_KEY in apps/ai-service/.env",
            ],
        }

    prompt_text = request.get("prompt", "")
    component_type = request.get("component_type", "")
    schema = request.get("schema", [])
    relationships = request.get("relationships", [])

    if not prompt_text or not prompt_text.strip():
        return {
            "error": "Please describe what you want to see on the dashboard.",
            "suggestions": [
                "Example: Show total number of orders as a KPI",
                "Example: Bar chart of orders grouped by status",
                "Example: Revenue trend over time by order_date",
            ],
        }

    if not schema:
        return {
            "error": "No tables found in this project. Sync data first before creating components.",
            "suggestions": [
                "Go to Overview tab and sync at least one connector",
                "Upload a CSV file to create tables",
            ],
        }

    # Build schema context for the AI
    table_names = [t.get("name", "") for t in schema]
    all_columns = {}
    for t in schema:
        all_columns[t.get("name", "")] = [c.get("name", "") for c in t.get("columns", [])]

    model = settings.openai_chat_model or "gpt-4o-mini"
    schema_summary = json.dumps(schema[:10], indent=2, default=str)
    rel_summary = json.dumps(relationships[:10], indent=2, default=str)

    system_prompt = f"""You are a dashboard component configuration generator. You MUST respond with valid JSON only.

Given the user's request in natural language, generate the appropriate component configuration.

Available component types: kpi, chart_bar, chart_line, chart_area, chart_pie, table, insight, summary, divider

Schema (tables with columns):
{schema_summary}

Relationships (FK links between tables):
{rel_summary}

Config fields by type:
- kpi: {{ "table_name": "...", "column": "...", "aggregation": "count|sum|avg|max|min", "prefix": "", "suffix": "" }}
- chart_bar: {{ "table_name": "...", "group_by": "...", "column": "...", "aggregation": "count" }}
- chart_line: {{ "table_name": "...", "date_col": "...", "column": "...", "aggregation": "count" }}
- chart_area: {{ "table_name": "...", "date_col": "...", "column": "...", "aggregation": "count" }}
- chart_pie: {{ "table_name": "...", "group_by": "...", "column": "...", "aggregation": "count" }}
- table: {{ "table_name": "...", "limit": 10 }}
- insight: {{ "table_name": "...", "prompt": "..." }}
- summary: {{ "table_name": "...", "prompt": "..." }} or {{ "text": "..." }} for static text
- divider: {{}}

IMPORTANT RULES:
1. Use ONLY real table names and column names from the schema above.
2. For charts and KPIs: if the user's request references tables/columns that don't exist, return:
   {{ "error": "reason why it failed", "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"] }}
3. For charts: group_by must be a string/categorical column, date_col must be a date column.
4. For KPI aggregations like sum/avg/max/min: column must be a numeric type (number/integer).
5. For insight and summary: ALWAYS succeed — the user's text IS the prompt. Pick the most relevant table_name from the schema and use the user's text as the "prompt" field. These types do NOT require specific columns — they use AI text generation.
6. If the component_type hint is "insight" or "summary", ALWAYS return a valid config with table_name + prompt. NEVER return an error for insight/summary types.
7. Do NOT choose id-like columns for group_by/date/column unless the user explicitly asks. Avoid id, *_id, *Id, uuid, guid, identifier, primary/foreign keys.

If the request IS valid, return this JSON:
{{
  "component_type": "...",
  "title": "...",
  "config": {{ ... }}
}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client,
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt_text},
            ],
            temperature=0.2,
            max_tokens=1000,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)

        # If AI returned an error with suggestions, pass it through
        # BUT for insight/summary: override the error — these types should always work
        if data.get("error"):
            if component_type in ("insight", "summary"):
                # Force a valid insight/summary config — AI shouldn't have errored for these types
                best_table = table_names[0] if table_names else ""
                data = {
                    "component_type": component_type,
                    "title": prompt_text[:50].strip(),
                    "config": {"table_name": best_table, "prompt": prompt_text},
                }
            else:
                return data

        # Validate the generated config
        config = data.get("config", {})
        comp_type = data.get("component_type", "")

        # Validate table_name exists
        cfg_table = config.get("table_name", "")
        if cfg_table and cfg_table not in table_names:
            closest = [t for t in table_names if cfg_table.lower() in t.lower() or t.lower() in cfg_table.lower()]
            return {
                "error": f"Table '{cfg_table}' not found in your data.",
                "suggestions": [
                    f"Available tables: {', '.join(table_names)}",
                ] + ([f"Did you mean: {closest[0]}?"] if closest else []) + [
                    f"Try: Show total records from {table_names[0]}" if table_names else "Sync data first",
                ],
            }

        # Validate column exists in the table (skip for insight/summary/divider — they don't use columns)
        if comp_type not in ("insight", "summary", "divider") and cfg_table and cfg_table in all_columns:
            for col_field in ["column", "group_by", "date_col"]:
                col_val = config.get(col_field, "")
                if col_val and col_val not in all_columns[cfg_table]:
                    return {
                        "error": f"Column '{col_val}' not found in table '{cfg_table}'.",
                        "suggestions": [
                            f"Available columns in {cfg_table}: {', '.join(all_columns[cfg_table][:15])}",
                            f"Try rephrasing: use one of the columns above in your prompt",
                        ],
                    }

        # If user specified a component_type, override AI's choice
        if component_type and component_type != 'auto':
            data["component_type"] = component_type

        return data
    except Exception as e:
        logger.warning(f"[Sense] Component config generation failed: {e}")

        # For insight/summary/divider: NEVER return error — build a valid config
        if component_type in ("insight", "summary", "divider"):
            best_table = table_names[0] if table_names else ""
            return {
                "component_type": component_type,
                "title": prompt_text[:50].strip() if prompt_text else "AI Insight",
                "config": {} if component_type == "divider" else {"table_name": best_table, "prompt": prompt_text},
            }

        # For KPI: try to build a sensible fallback config from the schema
        if component_type == "kpi" and table_names:
            best_table = table_names[0]
            return {
                "component_type": "kpi",
                "title": prompt_text[:50].strip() if prompt_text else f"Total {best_table}",
                "config": {"table_name": best_table, "aggregation": "count"},
            }

        # For charts/tables: return error with helpful suggestions
        example_prompts = []
        if table_names:
            t = table_names[0]
            cols = all_columns.get(t, [])
            example_prompts.append(f"Show total count of {t} as a KPI")
            if cols:
                example_prompts.append(f"Bar chart of {t} grouped by {cols[0]}")
                date_cols = [c.get("name") for t_info in schema for c in t_info.get("columns", []) if c.get("data_type") == "date"]
                if date_cols:
                    example_prompts.append(f"Line chart of {t} over time by {date_cols[0]}")
        return {
            "error": f"Failed to generate component: {str(e)[:200]}",
            "suggestions": example_prompts or [
                "Try a simpler prompt like: Show total orders as a KPI",
                "Make sure you reference actual table and column names",
            ],
        }


# ─── Phase 5: AI Insight for dashboard components ────────────────────────────

@router.post("/generate-insight")
async def sense_generate_insight(request: Dict[str, Any]):
    """Single-component insight generation."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        return {"insight": f"This dataset contains {request.get('record_count', 0)} records."}

    model = settings.openai_chat_model or "gpt-4o-mini"
    prompt_text = request.get("prompt", "Summarize this data")
    records = request.get("sample_records", [])
    count = request.get("record_count", 0)

    prompt = f"""Task: {prompt_text}
Total records: {count}
Sample data: {json.dumps(records[:5], indent=2, default=str)}

Write a 2-3 sentence business insight. Be specific and data-driven. No fluff.
Return JSON: {{"insight": "..."}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client, model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3, max_tokens=300,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)
        return {"insight": data.get("insight", f"Dataset contains {count} records.")}
    except Exception as e:
        logger.warning(f"[Sense] Insight generation failed: {e}")
        return {"insight": f"This dataset contains {count} records."}


# ─── Phase 6: AI Chat (RAG) ───────────────────────────────────────────────────

class SenseChatRequest(BaseModel):
    project_id: str
    project_name: str
    question: str
    schema_context: List[Dict[str, Any]] = []
    qdrant_results: List[Dict[str, Any]] = []
    relationships: List[Dict[str, Any]] = []
    conversation_history: List[Dict[str, str]] = []


class SenseChatRefineRequest(BaseModel):
    question: str
    original_answer: str
    sql_result: Any


@router.post("/chat")
async def sense_chat(request: SenseChatRequest):
    """RAG chat endpoint for Sense projects."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        return {
            "answer": "AI chat is not available — no LLM configured.",
            "evidence": [],
            "query_type": "explore",
            "suggested_sql": None,
            "needs_sql": False,
        }

    model = settings.openai_chat_model or "gpt-4o-mini"

    # Send ALL tables but with compact column lists (name + type only, max 10 per table)
    compact_schema = []
    for t in request.schema_context:
        cols = t.get("columns", [])[:10]
        compact_schema.append({
            "id": t.get("id"),
            "name": t.get("name"),
            "row_count": t.get("row_count", 0),
            "columns": [{"name": c.get("name"), "type": c.get("data_type")} for c in cols],
        })
    schema_str = json.dumps(compact_schema, indent=1)
    rel_str = json.dumps(request.relationships[:10], indent=2)
    qdrant_str = json.dumps(request.qdrant_results[:5], indent=2, default=str)
    history_str = json.dumps(request.conversation_history[-6:], indent=2)

    system_prompt = f"""You are a data intelligence assistant for "{request.project_name}".
You MUST respond with valid JSON. Answer questions about the user's data.

Schema (each table has an "id" field you MUST use in SQL):
{schema_str}

Relationships:
{rel_str}

Relevant records from semantic search:
{qdrant_str}

Recent conversation:
{history_str}

CRITICAL RULES:
1. For ANY question about counts, totals, sums, averages, max, min, filtering, grouping, or "how many":
   - Set query_type="aggregate", needs_sql=true
   - Write a SQLite query using this EXACT pattern:
     SELECT COUNT(*) as value FROM sense_records WHERE table_id = '<TABLE_ID>' AND json_extract(data, '$.column_name') = 'value'
   - For SUM: SELECT SUM(CAST(json_extract(data, '$.column_name') AS REAL)) as value FROM sense_records WHERE table_id = '<TABLE_ID>'
   - For GROUP BY: SELECT json_extract(data, '$.col') as label, COUNT(*) as cnt FROM sense_records WHERE table_id = '<TABLE_ID>' GROUP BY label ORDER BY cnt DESC
   - ALWAYS use the table "id" from the schema above (NOT the table name).
   - The answer field should say "Let me calculate that..." — the system will replace it with the actual result.

2. For lookup questions (find specific records): set query_type="lookup", use qdrant_results as evidence.

3. For schema/explore questions (what tables exist, what columns): set query_type="explore", answer directly from schema.

4. NEVER say "I cannot calculate" or "you would need to" — ALWAYS write the SQL and set needs_sql=true for any data question.

Return JSON:
{{
  "answer": "...",
  "evidence": [],
  "query_type": "lookup|aggregate|explore",
  "suggested_sql": "SELECT ... FROM sense_records WHERE table_id = '...' ...",
  "needs_sql": true
}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client,
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Question: {request.question}"},
            ],
            temperature=0.3,
            max_tokens=1000,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)
        return {
            "answer": data.get("answer", "I couldn't find a clear answer from the available data."),
            "evidence": data.get("evidence", []),
            "query_type": data.get("query_type", "explore"),
            "suggested_sql": data.get("suggested_sql"),
            "needs_sql": bool(data.get("needs_sql", False)),
        }
    except Exception as e:
        logger.warning(f"[Sense] Chat failed: {e}")
        return {
            "answer": "I encountered an error while processing your question. Please try again.",
            "evidence": [],
            "query_type": "explore",
            "suggested_sql": None,
            "needs_sql": False,
        }


@router.post("/chat/refine")
async def sense_chat_refine(request: SenseChatRefineRequest):
    """Refine an answer after SQL execution."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    if not client:
        return {"answer": request.original_answer}

    model = settings.openai_chat_model or "gpt-4o-mini"

    prompt = f"""The user asked: {request.question}
Initial answer: {request.original_answer}
SQL query result: {json.dumps(request.sql_result, default=str)}

Refine the answer to incorporate the actual data from the SQL result.
Be specific and precise. 2-3 sentences max.
Return JSON: {{"answer": "..."}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client, model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2, max_tokens=300,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)
        return {"answer": data.get("answer", request.original_answer)}
    except Exception:
        return {"answer": request.original_answer}


@router.post("/suggested-questions")
async def sense_suggested_questions(request: Dict[str, Any]):
    """Generate 5 suggested questions based on schema + ER relationships."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings

    client = get_llm_client()
    schema = request.get("schema", [])
    relationships = request.get("relationships", [])
    project_name = request.get("project_name", "this data")

    if not schema:
        return {"questions": []}

    if not client:
        # Heuristic fallback
        questions = []
        for t in schema[:2]:
            name = t.get("display_name") or t.get("name", "records")
            questions.append(f"How many {name} are in the dataset?")
            questions.append(f"What are the most recent {name}?")
        for rel in relationships[:1]:
            left = rel.get("from_table_name", "records")
            right = rel.get("to_table_name", "related records")
            questions.append(f"How do {left} relate to {right}, and which groups stand out?")
        questions.append("What does this dataset represent?")
        return {"questions": questions[:5]}

    model = settings.openai_chat_model or "gpt-4o-mini"
    prompt = f"""Data schema for "{project_name}":
{json.dumps(schema[:5], indent=2)}

Detected relationships (ER links):
{json.dumps(relationships[:12], indent=2)}

Generate 5 interesting business questions a user might ask about this specific dataset.
Requirements:
- Make each question specific and directly answerable from the provided schema/relationships.
- Reflect the domain suggested by table/column names (HR, finance, support, sales, etc).
- Include at least 1 cross-table question that uses detected relationships.
- Avoid generic placeholders like "this table" or "your data".
Return JSON: {{"questions": ["...", "...", "...", "...", "..."]}}"""

    try:
        result, _ = await llm_chat_completion_with_usage(
            client=client, model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.5, max_tokens=400,
            response_format={"type": "json_object"},
        )
        data = _parse_json_from_text(result)
        return {"questions": data.get("questions", [])[:5]}
    except Exception as e:
        logger.warning(f"[Sense] Suggested questions failed: {e}")
        return {"questions": []}


# ─── Phase 8: PDF Export ──────────────────────────────────────────────────────

@router.post("/export-pdf")
async def sense_export_pdf(request: Dict[str, Any]):
    """Generate a PDF report for a Sense dashboard."""
    try:
        import io
        import pdfkit  # type: ignore
    except ImportError:
        from fastapi.responses import Response
        raise HTTPException(status_code=501, detail="PDF export requires pdfkit/wkhtmltopdf")

    dashboard_name = request.get("dashboard_name", "Dashboard")
    project_name = request.get("project_name", "Sense Project")
    components = request.get("components", [])
    generated_at = request.get("generated_at", "")

    # Build HTML
    rows_html = ""
    for comp in components:
        ctype = comp.get("component_type") or comp.get("type", "")
        title = comp.get("title", "")
        data = comp.get("data") or {}
        if ctype == "kpi":
            val = data.get("formatted") or data.get("value", "—")
            rows_html += f'<div class="kpi"><span class="kpi-label">{title}</span><span class="kpi-value">{val}</span></div>'
        elif ctype in ("chart_line", "chart_bar", "chart_pie", "chart_area"):
            rows_html += f'<div class="section"><h3>{title}</h3><p class="muted">Chart data: {len(data.get("data", []))} data points</p></div>'
        elif ctype == "table":
            rows = data.get("rows", [])
            rows_html += f'<div class="section"><h3>{title}</h3><p class="muted">{len(rows)} records shown</p></div>'
        elif ctype in ("insight", "summary"):
            text = data.get("text", "")
            rows_html += f'<div class="insight"><h3>{title}</h3><p>{text}</p></div>'

    html = f"""<!DOCTYPE html>
<html><head><meta charset="UTF-8">
<style>
  body {{ font-family: Arial, sans-serif; color: #1a1a2e; margin: 0; padding: 24px; }}
  h1 {{ color: #6d28d9; font-size: 22px; margin-bottom: 4px; }}
  .meta {{ color: #6b7280; font-size: 12px; margin-bottom: 24px; }}
  .kpi {{ display: inline-block; margin: 8px 16px 8px 0; padding: 16px 24px; background: #f5f3ff; border-radius: 8px; min-width: 160px; }}
  .kpi-label {{ display: block; font-size: 12px; color: #6b7280; }}
  .kpi-value {{ display: block; font-size: 28px; font-weight: bold; color: #6d28d9; }}
  .section {{ margin: 16px 0; padding: 12px 16px; border: 1px solid #e5e7eb; border-radius: 8px; }}
  .insight {{ margin: 16px 0; padding: 12px 16px; background: #f9fafb; border-left: 4px solid #6d28d9; border-radius: 4px; }}
  .muted {{ color: #6b7280; font-size: 13px; }}
  h3 {{ margin: 0 0 8px 0; font-size: 14px; color: #374151; }}
</style>
</head><body>
<h1>{dashboard_name}</h1>
<div class="meta">{project_name} · Generated {generated_at[:10] if generated_at else ''}</div>
{rows_html}
</body></html>"""

    try:
        from fastapi.responses import Response
        pdf_bytes = pdfkit.from_string(html, False)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{dashboard_name}.pdf"'},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {str(e)}")
