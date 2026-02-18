"""
Vector store using Qdrant. Used for:
- Chat RAG: per-org Salesforce metadata (metadata_<slug>_<id> or org_<id>)
- Document store: global knowledge base (global_knowledge_base)
- Wisdom AI: per-org synced schema (wisdom_<slug>_<id> or wisdom_<id>)
"""
import logging
import re
import uuid
from typing import List, Dict, Any, Optional, Tuple, Union

from openai import OpenAI

from app.config import settings

logger = logging.getLogger(__name__)

VECTOR_SIZE = getattr(settings, "vector_size", 1536)
GLOBAL_DOCS_COLLECTION = "global_knowledge_base"
USE_HYBRID = getattr(settings, "qdrant_hybrid", False)
DENSE_VECTOR_NAME = "default"
SPARSE_VECTOR_NAME = "sparse"
SPARSE_MAX_INDICES = 1000
SPARSE_MODULO = 100_000


def _slug_from_org_name(org_name: str) -> str:
    """Human-readable slug for collection names, e.g. 'Gruve POC Org' -> 'gruve_poc_org'."""
    if not org_name or not org_name.strip():
        return ""
    slug = re.sub(r"[^a-z0-9]+", "_", org_name.lower().strip())
    return slug.strip("_")[:64]


def _short_org_id(org_id: str) -> str:
    """First 8 chars of org_id without dashes for uniqueness in collection names."""
    return (org_id or "").replace("-", "")[:8]


def _openai_embed(text: str) -> List[float]:
    """Single text embedding via OpenAI."""
    client = OpenAI(api_key=settings.openai_api_key)
    r = client.embeddings.create(
        model=settings.openai_embedding_model,
        input=text,
    )
    return r.data[0].embedding


def _openai_embed_batch(texts: List[str]) -> List[List[float]]:
    """Batch embed (OpenAI accepts multiple inputs)."""
    if not texts:
        return []
    client = OpenAI(api_key=settings.openai_api_key)
    r = client.embeddings.create(
        model=settings.openai_embedding_model,
        input=texts,
    )
    by_index = {e.index: e.embedding for e in r.data}
    return [by_index.get(i, [0.0] * VECTOR_SIZE) for i in range(len(texts))]


def _sparse_vector_from_text(text: str) -> Tuple[List[int], List[float]]:
    """Build a simple sparse vector from text (token counts) for hybrid search. Returns (indices, values)."""
    if not text or not text.strip():
        return [], []
    tokens = re.findall(r"\b\w+\b", text.lower())
    counts: Dict[int, float] = {}
    for t in tokens:
        idx = hash(t) % SPARSE_MODULO
        if idx < 0:
            idx += SPARSE_MODULO
        counts[idx] = counts.get(idx, 0.0) + 1.0
    sorted_items = sorted(counts.items(), key=lambda x: -x[1])[:SPARSE_MAX_INDICES]
    return [i for i, _ in sorted_items], [v for _, v in sorted_items]


def _safe_collection_name(org_id: str) -> str:
    return (org_id or "").replace("-", "_").replace(" ", "_")[:128]


def _to_qdrant_id(logical_id: str) -> uuid.UUID:
    """Convert a logical point ID string to a valid Qdrant point ID (UUID). Qdrant accepts only UUID or unsigned int."""
    return uuid.uuid5(uuid.NAMESPACE_DNS, logical_id)


def _metadata_and_wisdom_names(org_id: str, org_name: Optional[str] = None) -> Tuple[str, str]:
    """
    Return (metadata_collection_name, wisdom_collection_name).
    If org_name is provided, use readable names: metadata_{slug}_{short_id}, wisdom_{slug}_{short_id}.
    Otherwise use legacy: org_{safe_id}, wisdom_{safe_id}.
    """
    if org_name and _slug_from_org_name(org_name):
        slug = _slug_from_org_name(org_name)
        short_id = _short_org_id(org_id)
        return f"metadata_{slug}_{short_id}", f"wisdom_{slug}_{short_id}"
    safe = _safe_collection_name(org_id)
    return f"org_{safe}", f"wisdom_{safe}"


class VectorStoreManager:
    """Qdrant-based vector store for metadata, documents, and Wisdom AI. Optional url/api_key override for per-request (e.g. Qdrant Cloud)."""

    def __init__(self, url: Optional[str] = None, api_key: Optional[str] = None):
        self._client = None
        self._url = url
        self._api_key = api_key

    def _get_client(self):
        if self._client is None:
            try:
                from qdrant_client import QdrantClient
                from qdrant_client.http import models as qdrant_models
            except ImportError as e:
                raise RuntimeError(
                    "qdrant-client not installed. pip install qdrant-client"
                ) from e
            url = self._url if self._url is not None else settings.qdrant_url
            # Qdrant Cloud requires port 6333; console shows URL without port
            if url and "cloud.qdrant.io" in url and ":6333" not in url and url.rstrip("/").count(":") == 1:
                url = url.rstrip("/") + ":6333"
            kwargs = {"url": url}
            key = self._api_key if self._api_key is not None else getattr(settings, "qdrant_api_key", None)
            if key:
                kwargs["api_key"] = key
            self._client = QdrantClient(**kwargs)
            logger.info(f"Qdrant connected: {url}")
        return self._client

    def _ensure_collection(self, name: str, vector_size: int = VECTOR_SIZE):
        from qdrant_client.http import models as qdrant_models

        client = self._get_client()
        try:
            client.get_collection(name)
        except Exception:
            if USE_HYBRID:
                # Simple Hybrid Search: dense + sparse (so Qdrant Cloud shows this type instead of "default")
                client.create_collection(
                    collection_name=name,
                    vectors_config={
                        DENSE_VECTOR_NAME: qdrant_models.VectorParams(
                            size=vector_size,
                            distance=qdrant_models.Distance.COSINE,
                        )
                    },
                    sparse_vectors_config={
                        SPARSE_VECTOR_NAME: qdrant_models.SparseVectorParams(),
                    },
                )
                logger.info(f"Created Qdrant collection (hybrid): {name}")
            else:
                client.create_collection(
                    collection_name=name,
                    vectors_config=qdrant_models.VectorParams(
                        size=vector_size,
                        distance=qdrant_models.Distance.COSINE,
                    ),
                )
                logger.info(f"Created Qdrant collection: {name}")

    # ----- Chat metadata (per-org) -----
    def _metadata_collection_name(self, org_id: str, org_name: Optional[str] = None) -> str:
        return _metadata_and_wisdom_names(org_id, org_name)[0]

    def _wisdom_collection_name(self, org_id: str, org_name: Optional[str] = None) -> str:
        return _metadata_and_wisdom_names(org_id, org_name)[1]

    def get_or_create_collection(self, org_id: str, org_name: Optional[str] = None) -> str:
        """Return metadata collection name; ensure it exists."""
        name = self._metadata_collection_name(org_id, org_name)
        self._ensure_collection(name)
        return name

    def list_collection_names(self) -> List[str]:
        """List all collection names in Qdrant (for verification from API)."""
        try:
            client = self._get_client()
            result = client.get_collections()
            # qdrant-client can return result.collections or result.result.collections; handle both object and dict shapes
            collections = getattr(result, "collections", None)
            if not collections and hasattr(result, "result"):
                inner = getattr(result, "result", None)
                collections = getattr(inner, "collections", None) if inner else None
            if not collections and isinstance(getattr(result, "__dict__", None), dict):
                result_dict = getattr(result, "__dict__", {}) or {}
                inner = result_dict.get("result")
                if isinstance(inner, dict):
                    collections = inner.get("collections")
                elif inner is not None:
                    collections = getattr(inner, "collections", None)
            if collections is None and hasattr(result, "__iter__") and not isinstance(result, (str, bytes)):
                collections = list(result)
            collections = collections or []
            names = []
            for c in collections:
                n = getattr(c, "name", None)
                if n is None and isinstance(c, dict):
                    n = c.get("name")
                if n is not None:
                    names.append(str(n))
            logger.info(f"Qdrant collections listed: {names} (total {len(names)})")
            return names
        except Exception as e:
            logger.warning(f"Failed to list Qdrant collections: {e}", exc_info=True)
            return []

    def index_metadata(self, org_id: str, metadata: Dict[str, Any], org_name: Optional[str] = None) -> int:
        """Index Salesforce metadata into Qdrant (for Chat RAG)."""
        from qdrant_client.http import models as qdrant_models

        collection_name = self._metadata_collection_name(org_id, org_name)
        self._ensure_collection(collection_name)

        documents = []
        payloads = []

        for obj in metadata.get("objects", []):
            obj_name = obj.get("name", "Unknown")
            obj_text = f"Object: {obj_name}\nLabel: {obj.get('label', '')}\nFields: {len(obj.get('fields', []))}"
            if obj.get("fields"):
                field_names = [f.get("name", "") for f in obj["fields"][:20]]
                obj_text += f"\nField names: {', '.join(field_names)}"
            documents.append(obj_text)
            payloads.append({"type": "object", "name": obj_name, "text": obj_text})

        for cls in metadata.get("apexClasses", []):
            cls_name = cls.get("name", "Unknown")
            cls_text = f"Apex Class: {cls_name}\n"
            if cls.get("body"):
                cls_text += cls["body"][:2000]
            documents.append(cls_text)
            payloads.append({"type": "apex_class", "name": cls_name, "text": cls_text})

        for trigger in metadata.get("apexTriggers", []):
            trigger_name = trigger.get("name", "Unknown")
            trigger_text = f"Apex Trigger: {trigger_name}\nObject: {trigger.get('tableEnumOrId', '')}\n"
            if trigger.get("body"):
                trigger_text += trigger["body"][:2000]
            documents.append(trigger_text)
            payloads.append({"type": "trigger", "name": trigger_name, "text": trigger_text})

        for flow in metadata.get("flows", []):
            flow_name = flow.get("fullName", flow.get("name", "Unknown"))
            flow_text = f"Flow: {flow_name}\nType: {flow.get('processType', 'Unknown')}\nStatus: {flow.get('status', 'Unknown')}"
            documents.append(flow_text)
            payloads.append({"type": "flow", "name": flow_name, "text": flow_text})

        for lwc in metadata.get("lwcComponents", []):
            lwc_name = lwc.get("developerName", lwc.get("DeveloperName", "Unknown"))
            lwc_label = lwc.get("masterLabel", lwc.get("MasterLabel", ""))
            lwc_text = f"Lightning Web Component: {lwc_name}\nLabel: {lwc_label}"
            if lwc.get("description") or lwc.get("Description"):
                lwc_text += f"\nDescription: {lwc.get('description', lwc.get('Description', ''))}"
            documents.append(lwc_text)
            payloads.append({"type": "lwc", "name": lwc_name, "text": lwc_text})

        for aura in metadata.get("auraComponents", []):
            aura_name = aura.get("developerName", aura.get("DeveloperName", "Unknown"))
            aura_label = aura.get("masterLabel", aura.get("MasterLabel", ""))
            aura_text = f"Aura Component: {aura_name}\nLabel: {aura_label}"
            if aura.get("description") or aura.get("Description"):
                aura_text += f"\nDescription: {aura.get('description', aura.get('Description', ''))}"
            documents.append(aura_text)
            payloads.append({"type": "aura", "name": aura_name, "text": aura_text})

        if not documents:
            return 0

        vectors = _openai_embed_batch(documents)
        client = self._get_client()
        # Stable IDs so re-index overwrites
        ids_meta = [
            f"{org_id}_obj_{p.get('name', i)}" if p.get("type") == "object"
            else f"{org_id}_cls_{p.get('name', i)}" if p.get("type") == "apex_class"
            else f"{org_id}_trg_{p.get('name', i)}" if p.get("type") == "trigger"
            else f"{org_id}_flow_{p.get('name', i)}" if p.get("type") == "flow"
            else f"{org_id}_lwc_{p.get('name', i)}" if p.get("type") == "lwc"
            else f"{org_id}_aura_{p.get('name', i)}"
            for i, p in enumerate(payloads)
        ]
        if USE_HYBRID:
            sparse_vecs = [_sparse_vector_from_text(p.get("text", "")) for p in payloads]
            points = []
            for uid, v, p, (sp_idx, sp_val) in zip(ids_meta, vectors, payloads, sparse_vecs):
                if not sp_idx:
                    sp_idx, sp_val = [0], [0.0]
                sparse = qdrant_models.SparseVector(indices=sp_idx, values=sp_val)
                points.append(
                    qdrant_models.PointStruct(
                        id=_to_qdrant_id(uid),
                        vector={DENSE_VECTOR_NAME: v},
                        sparse_vectors={SPARSE_VECTOR_NAME: sparse},
                        payload={**p, "org_id": org_id},
                    )
                )
        else:
            points = [
                qdrant_models.PointStruct(id=_to_qdrant_id(uid), vector=v, payload={**p, "org_id": org_id})
                for uid, v, p in zip(ids_meta, vectors, payloads)
            ]
        # wait=True so Qdrant persists before we return (helps dashboard show collection immediately)
        client.upsert(collection_name=collection_name, points=points, wait=True)
        # Verify collection exists and has points (so we don't report success when dashboard shows nothing)
        try:
            info = client.get_collection(collection_name)
            points_count = getattr(info, "points_count", None)
            if points_count is not None and points_count < len(points):
                logger.warning(f"Collection {collection_name} has {points_count} points, expected {len(points)}")
            # Confirm our collection appears in list (same connection the dashboard would use)
            all_names = self.list_collection_names()
            if collection_name not in all_names:
                logger.warning(f"Collection {collection_name} not in list_collection_names() result: {all_names}. Qdrant URL: {settings.qdrant_url}")
        except Exception as e:
            logger.error(f"Qdrant verification failed for {collection_name}: {e}")
            raise RuntimeError(f"Collection {collection_name} was not created in Qdrant. Is Qdrant running at {settings.qdrant_url}? {e}") from e
        logger.info(f"Indexed {len(documents)} items for org {org_id} into Qdrant collection {collection_name} at {settings.qdrant_url}")
        return len(documents)

    def search(self, org_id: str, query: str, k: int = 5, org_name: Optional[str] = None) -> List[Dict]:
        """Search metadata for an org (Chat RAG)."""
        try:
            collection_name = self._metadata_collection_name(org_id, org_name)
            self._ensure_collection(collection_name)
            qv = _openai_embed(query)
            client = self._get_client()
            query_vector = (DENSE_VECTOR_NAME, qv) if USE_HYBRID else qv
            results = client.search(
                collection_name=collection_name,
                query_vector=query_vector,
                limit=k,
            )
            items = []
            for hit in results:
                payload = hit.payload or {}
                items.append({
                    "text": payload.get("text", ""),
                    "metadata": {k: v for k, v in payload.items() if k not in ("text", "org_id")},
                    "distance": hit.score if hit.score is not None else 0,
                })
            return items
        except Exception as e:
            logger.error(f"Search error for org {org_id}: {e}")
            return []

    def delete_collection(self, org_id: str, org_name: Optional[str] = None):
        """Delete org metadata and wisdom collections for an org. No-op if a collection does not exist (404). Never raises."""
        client = self._get_client()
        for name in [self._metadata_collection_name(org_id, org_name), self._wisdom_collection_name(org_id, org_name)]:
            try:
                client.delete_collection(name)
                logger.info(f"Deleted collection {name}")
            except BaseException as e:
                err_msg = str(e).lower()
                if "404" in err_msg or "not found" in err_msg or "does not exist" in err_msg or "detail" in err_msg:
                    logger.info(f"Collection {name} did not exist (skip delete)")
                else:
                    logger.warning(f"Delete collection {name}: {e}")

    # ----- Document store (global knowledge base) -----
    def upsert_documents(
        self,
        collection_name: str,
        ids: List[str],
        documents: List[str],
        metadatas: List[Dict],
    ):
        from qdrant_client.http import models as qdrant_models

        self._ensure_collection(collection_name)
        vectors = _openai_embed_batch(documents)
        client = self._get_client()
        def _doc_id(uid: Union[str, uuid.UUID, int]) -> Union[uuid.UUID, int]:
            if isinstance(uid, str):
                return _to_qdrant_id(uid)
            return uid  # already UUID or int

        if USE_HYBRID:
            sparse_vecs = [_sparse_vector_from_text(doc) for doc in documents]
            points = []
            for uid, v, doc, meta in zip(ids, vectors, documents, metadatas):
                sp_idx, sp_val = _sparse_vector_from_text(doc)
                if not sp_idx:
                    sp_idx, sp_val = [0], [0.0]
                sparse = qdrant_models.SparseVector(indices=sp_idx, values=sp_val)
                points.append(
                    qdrant_models.PointStruct(
                        id=_doc_id(uid),
                        vector={DENSE_VECTOR_NAME: v},
                        sparse_vectors={SPARSE_VECTOR_NAME: sparse},
                        payload={"text": doc, **meta},
                    )
                )
        else:
            points = [
                qdrant_models.PointStruct(
                    id=_doc_id(uid),
                    vector=v,
                    payload={"text": doc, **meta},
                )
                for uid, v, doc, meta in zip(ids, vectors, documents, metadatas)
            ]
        client.upsert(collection_name=collection_name, points=points)

    def search_documents(
        self,
        collection_name: str,
        query: str,
        k: int = 5,
        filter_payload: Optional[Dict] = None,
    ) -> List[Dict]:
        from qdrant_client.http import models as qdrant_models

        try:
            self._ensure_collection(collection_name)
            qv = _openai_embed(query)
            client = self._get_client()
            query_filter = None
            if filter_payload and filter_payload.get("category"):
                cats = filter_payload["category"]
                if isinstance(cats, str):
                    cats = [cats]
                query_filter = qdrant_models.Filter(
                    must=[
                        qdrant_models.FieldCondition(
                            key="category",
                            match=qdrant_models.MatchAny(any=cats),
                        )
                    ]
                )
            query_vector = (DENSE_VECTOR_NAME, qv) if USE_HYBRID else qv
            results = client.search(
                collection_name=collection_name,
                query_vector=query_vector,
                limit=k,
                query_filter=query_filter,
            )
            items = []
            for hit in results:
                payload = hit.payload or {}
                items.append({
                    "content": payload.get("text", ""),
                    "document_name": payload.get("source", "Unknown"),
                    "category": payload.get("category", ""),
                    "section_title": payload.get("section_title", ""),
                    "distance": hit.score or 0,
                })
            return items
        except Exception as e:
            logger.error(f"Document search error: {e}")
            return []

    def get_document_ids_by_filter(self, collection_name: str, document_id: str) -> List[Any]:
        from qdrant_client.http import models as qdrant_models

        client = self._get_client()
        try:
            points, _ = client.scroll(
                collection_name=collection_name,
                scroll_filter=qdrant_models.Filter(
                    must=[
                        qdrant_models.FieldCondition(
                            key="document_id",
                            match=qdrant_models.MatchValue(value=document_id),
                        )
                    ]
                ),
                limit=1000,
            )
            return [p.id for p in (points or [])]
        except Exception as e:
            logger.warning(f"Scroll for document_id {document_id}: {e}")
            return []

    def delete_document_chunks(self, collection_name: str, point_ids: List[str]):
        if not point_ids:
            return
        client = self._get_client()
        client.delete(collection_name=collection_name, points_selector=point_ids)

    # ----- Wisdom AI (per-org schema for NL → object/chart) -----
    def index_wisdom(self, org_id: str, objects: List[Dict[str, Any]], org_name: Optional[str] = None) -> int:
        """
        Index synced object schema for Wisdom AI. Each object becomes a searchable doc
        so natural language maps to object (and optional groupBy field).
        objects: [{ apiName, label, recordCount, fieldNames?, relationships? }]
        """
        from qdrant_client.http import models as qdrant_models

        collection_name = self._wisdom_collection_name(org_id, org_name)
        self._ensure_collection(collection_name)

        documents = []
        payloads = []
        for o in objects:
            api_name = o.get("apiName", o.get("name", ""))
            label = o.get("label", api_name)
            field_names = o.get("fieldNames", o.get("fields", []))
            if isinstance(field_names, list) and field_names and isinstance(field_names[0], dict):
                field_names = [f.get("name", f.get("key", "")) for f in field_names]
            elif not isinstance(field_names, list):
                field_names = list(field_names) if isinstance(field_names, (list, tuple)) else []
            rels = o.get("relationships", [])
            rel_names = [r.get("toObject", r.get("toObjectName", "")) for r in rels] if isinstance(rels, list) else []
            # Build searchable text for "contacts by account", "show me opportunities", etc.
            doc = (
                f"Object: {api_name}. Label: {label}. "
                f"Fields: {', '.join(field_names[:30])}. "
                f"Relationships: {', '.join(rel_names)}. "
                f"Use for: {label.lower()}, {api_name.lower()}, records, table, chart, bar chart, pie chart, group by, count."
            )
            documents.append(doc)
            # Suggest groupBy: often the first relationship name field (e.g. Account_Name)
            group_hint = None
            for r in (rels or [])[:5]:
                to_obj = r.get("toObject", r.get("toObjectName", ""))
                if to_obj:
                    group_hint = f"{r.get('fromField', '')}_Name" or f"{to_obj}_Name"
                    break
            payloads.append({
                "text": doc,
                "objectApiName": api_name,
                "label": label,
                "fieldNames": field_names[:20],
                "groupByHint": group_hint,
                "org_id": org_id,
            })

        if not documents:
            return 0

        vectors = _openai_embed_batch(documents)
        client = self._get_client()
        wisdom_id = lambda i, p: _to_qdrant_id(f"wisdom_{org_id}_{p.get('objectApiName', i)}")
        if USE_HYBRID:
            sparse_vecs = [_sparse_vector_from_text(doc) for doc in documents]
            points = []
            for i, (v, p) in enumerate(zip(vectors, payloads)):
                sp_idx, sp_val = sparse_vecs[i] if i < len(sparse_vecs) else ([], [])
                if not sp_idx:
                    sp_idx, sp_val = [0], [0.0]
                sparse = qdrant_models.SparseVector(indices=sp_idx, values=sp_val)
                points.append(
                    qdrant_models.PointStruct(
                        id=wisdom_id(i, p),
                        vector={DENSE_VECTOR_NAME: v},
                        sparse_vectors={SPARSE_VECTOR_NAME: sparse},
                        payload=p,
                    )
                )
        else:
            points = [
                qdrant_models.PointStruct(
                    id=wisdom_id(i, p),
                    vector=v,
                    payload=p,
                )
                for i, (v, p) in enumerate(zip(vectors, payloads))
            ]
        client.upsert(collection_name=collection_name, points=points, wait=True)
        logger.info(f"Indexed {len(documents)} Wisdom objects for org {org_id} into {collection_name} at {settings.qdrant_url}")
        return len(documents)

    def search_wisdom(self, org_id: str, query: str, k: int = 3, org_name: Optional[str] = None) -> List[Dict]:
        """
        Semantic search over Wisdom schema. Returns best-matching objects (and hints)
        for natural language like "show me contacts by account" or "bar chart of opportunities".
        """
        try:
            collection_name = self._wisdom_collection_name(org_id, org_name)
            self._ensure_collection(collection_name)
            qv = _openai_embed(query)
            client = self._get_client()
            query_vector = (DENSE_VECTOR_NAME, qv) if USE_HYBRID else qv
            results = client.search(
                collection_name=collection_name,
                query_vector=query_vector,
                limit=k,
            )
            out = []
            for hit in results:
                p = hit.payload or {}
                out.append({
                    "objectApiName": p.get("objectApiName"),
                    "label": p.get("label"),
                    "groupByHint": p.get("groupByHint"),
                    "fieldNames": p.get("fieldNames", []),
                    "score": hit.score or 0,
                })
            return out
        except Exception as e:
            logger.error(f"Wisdom search error for org {org_id}: {e}")
            return []


def get_vector_store():
    """Return Qdrant or FAISS backend based on VECTOR_STORE_BACKEND env (qdrant | faiss)."""
    backend = getattr(settings, "vector_store_backend", "qdrant") or "qdrant"
    if backend.strip().lower() == "faiss":
        from app.services.vectorstore_faiss import FaissVectorStore
        return FaissVectorStore()
    return VectorStoreManager()


def get_store_for_request(vector_config=None):
    """Return vector store for this request. If vector_config is provided (from Connect Vector), use it; else use global."""
    if vector_config is None or not getattr(vector_config, "provider", None):
        return vector_store
    provider = (vector_config.provider or "").strip().lower()
    if provider == "qdrant":
        url = getattr(vector_config, "url", None) or settings.qdrant_url
        api_key = getattr(vector_config, "api_key", None) or ""
        return VectorStoreManager(url=url, api_key=api_key or None)
    if provider == "pinecone":
        api_key = getattr(vector_config, "api_key", None) or ""
        url = getattr(vector_config, "url", None) or ""
        if not api_key:
            return vector_store
        from app.services.vectorstore_pinecone import PineconeVectorStore
        return PineconeVectorStore(api_key=api_key, host=url.strip() or None)
    return vector_store


vector_store = get_vector_store()
