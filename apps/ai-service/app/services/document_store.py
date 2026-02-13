import logging
from typing import List, Dict, Any, Optional

from app.config import settings
from app.services.vectorstore import vector_store

logger = logging.getLogger(__name__)

GLOBAL_DOCS_COLLECTION = "global_knowledge_base"


class DocumentStore:
    """Vector store for uploaded documents (Global Knowledge Base)"""

    def get_collection(self):
        client = vector_store._get_client()
        return client.get_or_create_collection(
            name=GLOBAL_DOCS_COLLECTION,
            metadata={"type": "global_knowledge_base"},
        )

    def add_chunks(self, document_id: str, chunks: List[Dict], category: str = None):
        """Add document chunks to the global knowledge base"""
        collection = self.get_collection()

        documents = []
        metadatas = []
        ids = []

        for chunk in chunks:
            documents.append(chunk["content"])
            metadatas.append({
                "document_id": document_id,
                "category": category or "",
                "section_title": chunk.get("section_title", ""),
                "source": chunk.get("metadata", {}).get("source", ""),
            })
            ids.append(f"doc_{document_id}_chunk_{chunk['chunk_index']}")

        if documents:
            batch_size = 100
            for i in range(0, len(documents), batch_size):
                collection.upsert(
                    documents=documents[i:i + batch_size],
                    metadatas=metadatas[i:i + batch_size],
                    ids=ids[i:i + batch_size],
                )

        logger.info(f"Added {len(documents)} chunks for document {document_id}")

    def search(
        self,
        query: str,
        categories: List[str] = None,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """Search documents by semantic similarity"""
        try:
            collection = self.get_collection()

            where_filter = None
            if categories:
                where_filter = {"category": {"$in": categories}}

            results = collection.query(
                query_texts=[query],
                n_results=top_k,
                where=where_filter,
            )

            items = []
            if results and results["documents"]:
                for i, doc in enumerate(results["documents"][0]):
                    meta = results["metadatas"][0][i] if results["metadatas"] else {}
                    items.append({
                        "content": doc,
                        "document_name": meta.get("source", "Unknown"),
                        "category": meta.get("category", ""),
                        "section_title": meta.get("section_title", ""),
                        "distance": results["distances"][0][i] if results["distances"] else 0,
                    })

            return items
        except Exception as e:
            logger.error(f"Document search error: {e}")
            return []

    def delete_document(self, document_id: str):
        """Delete all chunks for a document"""
        try:
            collection = self.get_collection()
            # Get IDs for this document
            results = collection.get(
                where={"document_id": document_id},
            )
            if results and results["ids"]:
                collection.delete(ids=results["ids"])
                logger.info(f"Deleted chunks for document {document_id}")
        except Exception as e:
            logger.error(f"Delete document error: {e}")


document_store = DocumentStore()
