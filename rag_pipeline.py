import os
import json
import re
import math
import numpy as np
try:
    import faiss
    HAS_FAISS = True
except ImportError:
    faiss = None
    HAS_FAISS = False
from dotenv import load_dotenv

# Load environment variables (.env)
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

DATA_PATH = os.path.join(os.path.dirname(__file__), "data", "knowledge_base.json")
FAISS_INDEX_FILE = os.path.join(os.path.dirname(__file__), "faiss_store.index")
VOCAB_FILE = os.path.join(os.path.dirname(__file__), "vocab.json")

STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", 
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", 
    "by", "can", "did", "do", "does", "doing", "down", "during", "each", "few", "for", "from", 
    "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself", "him", 
    "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just", "me", 
    "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only", 
    "or", "other", "our", "ours", "ourselves", "out", "over", "own", "s", "same", "she", "should", 
    "so", "some", "such", "t", "than", "that", "the", "their", "theirs", "them", "themselves", 
    "then", "there", "these", "they", "this", "those", "through", "to", "too", "under", "until", 
    "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom", 
    "why", "will", "with", "you", "your", "yours", "yourself", "yourselves"
}

class LightweightEmbedder:
    """
    Semantic keyword and feature embedder with stopword suppression and TF-IDF weighting.
    """
    def __init__(self, dim=256):
        self.dim = dim
        self.vocab = {}
        self.idf = {}

    def tokenize(self, text):
        raw_words = re.findall(r"\b[a-zA-Z0-9_-]{2,}\b", text.lower())
        words = [w for w in raw_words if w not in STOPWORDS]
        return words if words else raw_words

    def fit(self, documents):
        doc_count = len(documents)
        df = {}

        for doc in documents:
            tokens = set(self.tokenize(doc))
            for t in tokens:
                df[t] = df.get(t, 0) + 1

        sorted_vocab = sorted(df.keys(), key=lambda w: df[w], reverse=True)[:self.dim]
        self.vocab = {word: idx for idx, word in enumerate(sorted_vocab)}
        self.idf = {word: math.log((doc_count + 1) / (df.get(word, 0) + 1)) + 1.2 for word in self.vocab}

    def encode(self, texts):
        if isinstance(texts, str):
            texts = [texts]

        vectors = np.zeros((len(texts), self.dim), dtype=np.float32)
        for i, text in enumerate(texts):
            tokens = self.tokenize(text)
            tf = {}
            for t in tokens:
                if t in self.vocab:
                    tf[t] = tf.get(t, 0) + 1

            for word, count in tf.items():
                idx = self.vocab[word]
                vectors[i, idx] = count * self.idf.get(word, 1.0)

            norm = np.linalg.norm(vectors[i])
            if norm > 0:
                vectors[i] /= norm

        return vectors

    def save(self, filepath):
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump({"vocab": self.vocab, "idf": self.idf, "dim": self.dim}, f)

    def load(self, filepath):
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
            self.vocab = data["vocab"]
            self.idf = data["idf"]
            self.dim = data["dim"]

class RAGPipeline:
    def __init__(self):
        self.dim = 256
        self.embedder = LightweightEmbedder(dim=self.dim)
        self.index = None
        self.docs = []
        self.init_pipeline()

    def init_pipeline(self):
        print("[*] Initializing Knowledge Base and FAISS Vector Store...")
        if not os.path.exists(DATA_PATH):
            raise FileNotFoundError(f"Knowledge base not found at: {DATA_PATH}")

        with open(DATA_PATH, "r", encoding="utf-8") as f:
            self.docs = json.load(f)

        raw_texts = [
            f"Topic: {item.get('topic', '')} Title: {item.get('title', '')} Question: {item.get('question', '')} Answer: {item.get('answer', '')}"
            for item in self.docs
        ]

        # Fit embedder on knowledge corpus
        self.embedder.fit(raw_texts)
        self.embedder.save(VOCAB_FILE)

        # Generate vectors
        self.vectors = self.embedder.encode(raw_texts)

        # Build FAISS Index if available
        if HAS_FAISS:
            self.index = faiss.IndexFlatIP(self.dim)
            self.index.add(self.vectors)
            faiss.write_index(self.index, FAISS_INDEX_FILE)
            print(f"[+] FAISS Index successfully built with {self.index.ntotal} knowledge vectors!")
        else:
            print(f"[+] Vector store initialized using NumPy cosine engine with {len(self.vectors)} vectors!")

    def retrieve_context(self, query: str, top_k: int = 3):
        """Similarity search to retrieve the most relevant knowledge pieces."""
        query_vector = self.embedder.encode(query)
        if HAS_FAISS and self.index is not None:
            scores, indices = self.index.search(query_vector, top_k)
            ranks = [(indices[0][r], float(scores[0][r])) for r in range(top_k)]
        else:
            # Fallback to pure NumPy Dot Product
            q = query_vector[0]
            sims = np.dot(self.vectors, q)
            top_indices = np.argsort(sims)[::-1][:top_k]
            ranks = [(idx, float(sims[idx])) for idx in top_indices]

        results = []
        for idx, score in ranks:
            if idx != -1 and idx < len(self.docs):
                item = self.docs[idx]
                results.append({
                    "item": item,
                    "score": score,
                    "content": f"Topic: {item.get('topic', item.get('title'))}\nQuestion: {item.get('question')}\nAnswer: {item.get('answer')}"
                })
        return results

    def answer_query(self, query: str, api_key: str = None) -> dict:
        """
        RAG Workflow:
        1. Contextual checks (greetings, guided steps)
        2. Query -> FAISS Vector Similarity Search.
        3. Context + Query -> Gemini LLM (if API key provided) OR Extractive Local RAG.
        """
        cleaned_query = query.strip().lower()

        # Handle direct guidance step response
        if cleaned_query in ["yes, guide me", "yes guide me", "guide me"]:
            return {
                "answer": "Here is how to initiate your return in 3 easy steps:\n\n1. Go to **My Orders** in your account.\n2. Tap the item and select **Initiate Return / Exchange**.\n3. Choose your pickup slot and preferred refund method (Original Mode or Store Credit).\n\nOur courier agent will pick up the package within 24-48 hours. Would you like to check the status of an existing order or return?",
                "sources": [{"topic": "Guided Return Process", "question": "Return Steps", "score": 1.0}],
                "engine": "Interactive Support Guide",
                "quick_replies": ["Track My Order", "Contact Human Agent", "Back to Menu"]
            }
        
        if cleaned_query in ["no, thanks", "no thanks", "no"]:
            return {
                "answer": "No problem at all! Feel free to ask anything else about products, orders, shipping, or store policies. Have a great day! 😊",
                "sources": [],
                "engine": "Interactive Support Guide",
                "quick_replies": ["Product Information", "Track My Order", "Store Policies"]
            }

        if cleaned_query in ["hi", "hello", "hey", "start", "help"]:
            return {
                "answer": "Hello! 👋 I'm your AI Customer Support Agent. How can I help you today?",
                "sources": [],
                "engine": "Welcome Engine",
                "quick_chips": ["Product Information", "Track My Order", "Return / Refund", "Store Policies"]
            }

        retrieved = self.retrieve_context(query, top_k=2)
        if not retrieved or retrieved[0]["score"] < 0.05:
            return {
                "answer": "I'm sorry, I couldn't find relevant details in the knowledge base. Please feel free to rephrase or reach out to our human customer support team at support@storeai.com or 1800-123-4567.",
                "sources": [],
                "engine": "Fallback Engine",
                "quick_chips": ["Product Information", "Track My Order", "Return / Refund", "Contact Support"]
            }

        context_text = "\n\n".join([r["content"] for r in retrieved])
        sources = [
            {"topic": r["item"].get("topic", r["item"].get("title")), "question": r["item"].get("question"), "score": round(r["score"], 3)}
            for r in retrieved
        ]

        # Check if query or top result is about clothing returns
        best_match = retrieved[0]["item"]
        has_guide_prompt = best_match.get("has_guide_prompt", False) or "return" in cleaned_query or "refund" in cleaned_query

        # Gemini LLM Integration
        gemini_key = api_key or os.environ.get("GEMINI_API_KEY")
        if gemini_key:
            try:
                from google import genai
                client = genai.Client(api_key=gemini_key)
                prompt = (
                    "You are a helpful, courteous AI Customer Support Assistant for an online retail apparel store.\n"
                    "Use the retrieved knowledge base context below to answer the user query.\n"
                    "Provide a clear, polite, and complete answer with bullet points if applicable.\n\n"
                    f"--- KNOWLEDGE BASE CONTEXT ---\n{context_text}\n\n"
                    f"--- USER QUERY ---\n{query}\n\n"
                    "Answer:"
                )
                response = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=prompt,
                )
                if response and response.text:
                    res_payload = {
                        "answer": response.text.strip(),
                        "sources": sources,
                        "engine": "Gemini AI + FAISS RAG"
                    }
                    if has_guide_prompt:
                        res_payload["quick_actions"] = [
                            {"label": "Yes, guide me", "icon": "fa-solid fa-check text-green-500", "action": "guide"},
                            {"label": "No, thanks", "icon": "fa-solid fa-ban text-gray-400", "action": "decline"}
                        ]
                    return res_payload
            except Exception:
                pass

        # High-Speed Deterministic Local RAG
        answer_text = best_match.get("answer")
        res_payload = {
            "answer": answer_text,
            "sources": sources,
            "engine": "FAISS Vector Search Engine (Local RAG)"
        }
        if has_guide_prompt:
            res_payload["quick_actions"] = [
                {"label": "Yes, guide me", "icon": "fa-solid fa-check text-success", "action": "guide"},
                {"label": "No, thanks", "icon": "fa-solid fa-ban text-muted", "action": "decline"}
            ]

        return res_payload

    # Admin Knowledge Management CRUD
    def add_document(self, doc_data: dict):
        new_id = max([d.get("id", 0) for d in self.docs], default=0) + 1
        doc_data["id"] = new_id
        if "updated_at" not in doc_data:
            from datetime import datetime
            doc_data["updated_at"] = datetime.now().strftime("%d %b %Y")
        if "status" not in doc_data:
            doc_data["status"] = "Active"

        self.docs.insert(0, doc_data)
        self._save_docs()
        self.init_pipeline()
        return doc_data

    def update_document(self, doc_id: int, updated_data: dict):
        for idx, doc in enumerate(self.docs):
            if doc.get("id") == doc_id:
                self.docs[idx].update(updated_data)
                from datetime import datetime
                self.docs[idx]["updated_at"] = datetime.now().strftime("%d %b %Y")
                self._save_docs()
                self.init_pipeline()
                return self.docs[idx]
        return None

    def delete_document(self, doc_id: int):
        original_len = len(self.docs)
        self.docs = [d for d in self.docs if d.get("id") != doc_id]
        if len(self.docs) < original_len:
            self._save_docs()
            self.init_pipeline()
            return True
        return False

    def _save_docs(self):
        with open(DATA_PATH, "w", encoding="utf-8") as f:
            json.dump(self.docs, f, indent=2)
