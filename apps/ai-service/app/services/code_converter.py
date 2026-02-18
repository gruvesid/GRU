import json
import logging
from typing import Optional, AsyncGenerator
from openai import AsyncOpenAI

from app.config import settings
from app.adapters import get_adapter
from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage, llm_chat_completion_stream

logger = logging.getLogger(__name__)

CONVERSION_PROMPT = """You are an expert code converter specializing in converting Salesforce Apex code to {target_crm} code.

## Conversion Rules

### Structure
- Apex Trigger → C# Plugin class implementing IPlugin
- Trigger.new → context.InputParameters["Target"] as Entity
- Trigger.old → context.PreEntityImages["PreImage"]
- trigger.isInsert → context.MessageName == "Create"
- trigger.isUpdate → context.MessageName == "Update"
- trigger.isDelete → context.MessageName == "Delete"

### Data Operations
- SOQL query → QueryExpression or FetchXML
- insert record → service.Create(entity)
- update record → service.Update(entity)
- delete record → service.Delete(entityName, id)
- Database.query() → service.RetrieveMultiple(query)

### Types
- Id → Guid
- String → string
- Integer → int
- Decimal → decimal or Money
- Boolean → bool
- Date → DateTime
- List<> → EntityCollection or List<>

### Error Handling
- System.debug() → tracingService.Trace()
- try/catch → try/catch with InvalidPluginExecutionException

### Important
- Always include using statements
- Register plugin for correct message and stage
- Use IOrganizationService for data operations
- Use ITracingService for logging

Convert the following Apex code to a C# Plugin. Include comments explaining the conversion.
"""


class CodeConverter:
    """Converts Apex code to C# Plugin code"""

    def __init__(self):
        self.client = None
        if settings.openai_api_key:
            self.client = AsyncOpenAI(api_key=settings.openai_api_key)

    async def convert(
        self,
        code: str,
        component_type: str,
        target_crm: str = "dynamics365",
        llm_provider: Optional[str] = None,
        llm_api_key: Optional[str] = None,
        llm_model: Optional[str] = None,
    ) -> dict:
        """Convert Apex code to target CRM code"""

        adapter = get_adapter(target_crm)

        if not adapter.supports_code_migration:
            return {
                "converted_code": "",
                "target_language": "N/A",
                "target_crm": adapter.display_name,
                "notes": [
                    f"{adapter.display_name} does not support server-side code.",
                    adapter.get_automation_approach({"type": component_type}),
                ],
            }

        # Determine target language
        target_language = "C#" if target_crm == "dynamics365" else "Deluge" if target_crm == "zoho" else "N/A"

        # Resolve LLM client: user override → default
        client = get_llm_client(llm_provider, llm_api_key, self.client)
        model = llm_model or settings.openai_chat_model

        if not client:
            converted = adapter.convert_code(code, component_type) or self._template_conversion(code, component_type)
            return {
                "converted_code": converted,
                "target_language": target_language,
                "target_crm": adapter.display_name,
                "notes": ["Template conversion - No LLM provider configured"],
            }

        try:
            prompt = CONVERSION_PROMPT.format(target_crm=adapter.display_name)
            crm_prompt = adapter.get_system_prompt()

            result = await llm_chat_completion_with_usage(
                client=client,
                model=model,
                messages=[
                    {"role": "system", "content": f"{prompt}\n\n{crm_prompt}"},
                    {
                        "role": "user",
                        "content": f"Component type: {component_type}\n\nApex Code:\n```apex\n{code}\n```",
                    },
                ],
                temperature=0.3,
                max_tokens=3000,
            )
            return {
                "converted_code": result["content"],
                "target_language": target_language,
                "target_crm": adapter.display_name,
                "notes": [],
                "usage": result["usage"],
            }

        except Exception as e:
            logger.error(f"Code conversion error ({llm_provider or 'openai'}): {e}")
            converted = adapter.convert_code(code, component_type) or self._template_conversion(code, component_type)
            return {
                "converted_code": converted,
                "target_language": target_language,
                "target_crm": adapter.display_name,
                "notes": [f"LLM conversion failed, using template: {str(e)}"],
            }

    async def convert_stream(
        self,
        code: str,
        component_type: str,
        target_crm: str = "dynamics365",
        llm_provider: Optional[str] = None,
        llm_api_key: Optional[str] = None,
        llm_model: Optional[str] = None,
    ) -> AsyncGenerator[str, None]:
        """Streaming code conversion. Yields SSE-formatted events."""

        adapter = get_adapter(target_crm)
        target_language = "C#" if target_crm == "dynamics365" else "Deluge" if target_crm == "zoho" else "N/A"

        if not adapter.supports_code_migration:
            msg = f"{adapter.display_name} does not support server-side code."
            yield f"data: {json.dumps({'type': 'chunk', 'content': msg})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'usage': {'input_tokens': 0, 'output_tokens': 0, 'model': 'none'}, 'full_content': msg, 'target_language': target_language, 'target_crm': adapter.display_name})}\n\n"
            return

        client = get_llm_client(llm_provider, llm_api_key, self.client)
        model = llm_model or settings.openai_chat_model

        if not client:
            converted = adapter.convert_code(code, component_type) or self._template_conversion(code, component_type)
            yield f"data: {json.dumps({'type': 'chunk', 'content': converted})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'usage': {'input_tokens': 0, 'output_tokens': 0, 'model': 'none'}, 'full_content': converted, 'target_language': target_language, 'target_crm': adapter.display_name, 'notes': ['Template conversion - No LLM provider configured']})}\n\n"
            return

        # Emit metadata event
        yield f"data: {json.dumps({'type': 'meta', 'target_language': target_language, 'target_crm': adapter.display_name})}\n\n"

        try:
            prompt = CONVERSION_PROMPT.format(target_crm=adapter.display_name)
            crm_prompt = adapter.get_system_prompt()

            async for event in llm_chat_completion_stream(
                client=client,
                model=model,
                messages=[
                    {"role": "system", "content": f"{prompt}\n\n{crm_prompt}"},
                    {"role": "user", "content": f"Component type: {component_type}\n\nApex Code:\n```apex\n{code}\n```"},
                ],
                temperature=0.3,
                max_tokens=3000,
            ):
                yield event
        except Exception as e:
            logger.error(f"Streaming conversion error ({llm_provider or 'openai'}): {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    def _template_conversion(self, code: str, component_type: str) -> str:
        """Fallback template conversion"""
        return f"""using System;
using Microsoft.Xrm.Sdk;

namespace SF2D365.Plugins
{{
    /// <summary>
    /// Converted from Salesforce {component_type}
    /// Original code provided below for reference
    /// </summary>
    public class ConvertedPlugin : IPlugin
    {{
        public void Execute(IServiceProvider serviceProvider)
        {{
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var serviceFactory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var service = serviceFactory.CreateOrganizationService(context.UserId);
            var tracingService = (ITracingService)serviceProvider.GetService(typeof(ITracingService));

            try
            {{
                var target = (Entity)context.InputParameters["Target"];

                // TODO: Convert the following Apex logic to C#
                // Original {component_type} code:
                /*
{code}
                */

                tracingService.Trace("Plugin executed successfully");
            }}
            catch (Exception ex)
            {{
                tracingService.Trace("Error: " + ex.Message);
                throw new InvalidPluginExecutionException(ex.Message);
            }}
        }}
    }}
}}"""


# Singleton
code_converter = CodeConverter()
