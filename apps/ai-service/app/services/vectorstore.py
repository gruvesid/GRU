import json
import logging
from typing import List, Dict, Any, Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Lazy import chromadb (incompatible with Python 3.14 due to pydantic v1)
_chromadb = None
_chromadb_available = None


def _get_chromadb():
    global _chromadb, _chromadb_available
    if _chromadb_available is None:
        try:
            import chromadb
            _chromadb = chromadb
            _chromadb_available = True
        except Exception as e:
            logger.warning(f"ChromaDB not available: {e}. Vector operations will be disabled.")
            _chromadb_available = False
    return _chromadb


class VectorStoreManager:
    """Manages per-tenant ChromaDB collections for Salesforce metadata"""

    def __init__(self):
        self.client = None

    def _get_client(self):
        if self.client is None:
            chromadb = _get_chromadb()
            if chromadb is None:
                raise RuntimeError("ChromaDB is not available (Python 3.14 compatibility issue). Use Python 3.12/3.13 for full vector store support.")
            try:
                # Try HTTP client first (if ChromaDB server is running)
                try:
                    client = chromadb.HttpClient(
                        host=settings.chroma_host,
                        port=settings.chroma_port,
                    )
                    client.heartbeat()  # Test connection
                    self.client = client
                    logger.info(f"ChromaDB connected via HTTP: {settings.chroma_host}:{settings.chroma_port}")
                except Exception:
                    # Fall back to persistent local storage (no server needed)
                    import os
                    persist_dir = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'chromadb')
                    os.makedirs(persist_dir, exist_ok=True)
                    self.client = chromadb.PersistentClient(path=persist_dir)
                    logger.info(f"ChromaDB using persistent local storage: {persist_dir}")
            except Exception as e:
                logger.error(f"ChromaDB initialization failed: {e}")
                raise
        return self.client

    def _collection_name(self, org_id: str) -> str:
        """Generate collection name for an org"""
        clean = org_id.replace("-", "_")
        return f"org_{clean}"

    def get_or_create_collection(self, org_id: str):
        """Get or create a collection for an org"""
        client = self._get_client()
        return client.get_or_create_collection(
            name=self._collection_name(org_id),
            metadata={"org_id": org_id},
        )

    def index_metadata(self, org_id: str, metadata: Dict[str, Any]) -> int:
        """Index Salesforce metadata into ChromaDB"""
        collection = self.get_or_create_collection(org_id)

        documents = []
        metadatas = []
        ids = []

        # Index objects
        for obj in metadata.get("objects", []):
            obj_name = obj.get("name", "Unknown")
            obj_text = f"Object: {obj_name}\nLabel: {obj.get('label', '')}\nFields: {len(obj.get('fields', []))}"

            if obj.get("fields"):
                field_names = [f.get("name", "") for f in obj["fields"][:20]]
                obj_text += f"\nField names: {', '.join(field_names)}"

            documents.append(obj_text)
            metadatas.append({"type": "object", "name": obj_name})
            ids.append(f"{org_id}_obj_{obj_name}")

        # Index Apex classes
        for cls in metadata.get("apexClasses", []):
            cls_name = cls.get("name", "Unknown")
            cls_text = f"Apex Class: {cls_name}\n"
            if cls.get("body"):
                cls_text += cls["body"][:2000]

            documents.append(cls_text)
            metadatas.append({"type": "apex_class", "name": cls_name})
            ids.append(f"{org_id}_cls_{cls_name}")

        # Index triggers (key is "apexTriggers" from MetadataExtractor)
        for trigger in metadata.get("apexTriggers", []):
            trigger_name = trigger.get("name", "Unknown")
            trigger_text = f"Apex Trigger: {trigger_name}\nObject: {trigger.get('tableEnumOrId', '')}\n"
            if trigger.get("body"):
                trigger_text += trigger["body"][:2000]

            documents.append(trigger_text)
            metadatas.append({"type": "trigger", "name": trigger_name})
            ids.append(f"{org_id}_trg_{trigger_name}")

        # Index flows
        for flow in metadata.get("flows", []):
            flow_name = flow.get("fullName", flow.get("name", "Unknown"))
            flow_text = f"Flow: {flow_name}\nType: {flow.get('processType', 'Unknown')}\nStatus: {flow.get('status', 'Unknown')}"

            documents.append(flow_text)
            metadatas.append({"type": "flow", "name": flow_name})
            ids.append(f"{org_id}_flow_{flow_name}")

        # Index Lightning Web Components
        for lwc in metadata.get("lwcComponents", []):
            lwc_name = lwc.get("developerName", lwc.get("DeveloperName", "Unknown"))
            lwc_label = lwc.get("masterLabel", lwc.get("MasterLabel", ""))
            lwc_text = f"Lightning Web Component: {lwc_name}\nLabel: {lwc_label}"
            if lwc.get("description") or lwc.get("Description"):
                lwc_text += f"\nDescription: {lwc.get('description', lwc.get('Description', ''))}"
            if lwc.get("apiVersion") or lwc.get("ApiVersion"):
                lwc_text += f"\nAPI Version: {lwc.get('apiVersion', lwc.get('ApiVersion', ''))}"

            documents.append(lwc_text)
            metadatas.append({"type": "lwc", "name": lwc_name})
            ids.append(f"{org_id}_lwc_{lwc_name}")

        # Index Aura Components
        for aura in metadata.get("auraComponents", []):
            aura_name = aura.get("developerName", aura.get("DeveloperName", "Unknown"))
            aura_label = aura.get("masterLabel", aura.get("MasterLabel", ""))
            aura_text = f"Aura Component: {aura_name}\nLabel: {aura_label}"
            if aura.get("description") or aura.get("Description"):
                aura_text += f"\nDescription: {aura.get('description', aura.get('Description', ''))}"
            if aura.get("apiVersion") or aura.get("ApiVersion"):
                aura_text += f"\nAPI Version: {aura.get('apiVersion', aura.get('ApiVersion', ''))}"

            documents.append(aura_text)
            metadatas.append({"type": "aura", "name": aura_name})
            ids.append(f"{org_id}_aura_{aura_name}")

        if documents:
            # Upsert in batches
            batch_size = 100
            for i in range(0, len(documents), batch_size):
                batch_docs = documents[i:i + batch_size]
                batch_meta = metadatas[i:i + batch_size]
                batch_ids = ids[i:i + batch_size]

                collection.upsert(
                    documents=batch_docs,
                    metadatas=batch_meta,
                    ids=batch_ids,
                )

            logger.info(f"Indexed {len(documents)} items for org {org_id}")

        return len(documents)

    def search(self, org_id: str, query: str, k: int = 5) -> List[Dict]:
        """Search metadata for an org"""
        try:
            collection = self.get_or_create_collection(org_id)
            results = collection.query(
                query_texts=[query],
                n_results=k,
            )

            items = []
            if results and results["documents"]:
                for i, doc in enumerate(results["documents"][0]):
                    items.append({
                        "text": doc,
                        "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                        "distance": results["distances"][0][i] if results["distances"] else 0,
                    })

            return items
        except Exception as e:
            logger.error(f"Search error for org {org_id}: {e}")
            return []

    def delete_collection(self, org_id: str):
        """Delete an org's collection"""
        try:
            client = self._get_client()
            client.delete_collection(self._collection_name(org_id))
            logger.info(f"Deleted collection for org {org_id}")
        except Exception as e:
            logger.warning(f"Delete collection error: {e}")


# Singleton
vector_store = VectorStoreManager()
