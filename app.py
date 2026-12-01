import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json
import time
from datetime import datetime
from flask import Flask, render_template, request, jsonify, redirect, url_for
from rag_pipeline import RAGPipeline

app = Flask(__name__)
app.secret_key = "ai_customer_support_secret_key_2026"

# Initialize RAG Pipeline at server startup
rag_pipeline = RAGPipeline()

# Settings state
SYSTEM_SETTINGS = {
    "ai_model": "gemini_flash",  # Default to Google Gemini 2.5 Flash LLM with FAISS RAG!
    "gemini_api_key": os.environ.get("GEMINI_API_KEY", ""),
    "confidence_threshold": 0.15,
    "max_context_chunks": 3,
    "auto_guide_returns": True,
    "system_prompt": "You are a courteous, helpful AI Customer Support Assistant for an online retail apparel store. Provide clear, accurate answers based on the knowledge base."
}

# Analytics & KPI Data
ANALYTICS_DATA = {
    "total_queries": 248,
    "active_users": 126,
    "faqs_count": 54,
    "avg_rating": 4.6,
    "queries_growth": "+12%",
    "users_growth": "+8%",
    "faqs_growth": "+5%",
    "rating_growth": "+0.3",
    "queries_over_time": {
        "labels": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        "values": [12, 25, 42, 38, 52, 60, 78]
    },
    "categories_distribution": {
        "Product Info": 35,
        "Order Tracking": 25,
        "Returns & Refunds": 20,
        "Payments": 10,
        "Others": 10
    }
}

# Chat Logs In-Memory Storage
CHAT_LOGS = [
    {
        "id": 1042,
        "user": "Gowtham (gowtham@store.com)",
        "query": "What is the return policy for clothing items?",
        "response": "Our return policy for clothing items: Returns are accepted within 30 days of delivery. Items must be unused, unwashed and with original tags...",
        "engine": "FAISS Vector RAG",
        "timestamp": "Today, 10:24 AM",
        "status": "Resolved",
        "score": 0.72
    },
    {
        "id": 1041,
        "user": "Priya Sharma (priya.s@gmail.com)",
        "query": "How do I track my order #ORD-78921?",
        "response": "You can track your order using the 'Track Order' menu or by entering Order ID #ORD-78921. Current Status: Out for Delivery.",
        "engine": "FAISS Vector RAG",
        "timestamp": "Today, 09:12 AM",
        "status": "Resolved",
        "score": 0.88
    },
    {
        "id": 1040,
        "user": "Rajesh Kumar (rajesh.k@outlook.com)",
        "query": "Do you accept Cash on Delivery for pin code 600001?",
        "response": "Yes, Cash on Delivery (COD) is available up to ₹5,000 per order for eligible pin codes including 600001.",
        "engine": "FAISS Vector RAG",
        "timestamp": "Yesterday, 04:45 PM",
        "status": "Resolved",
        "score": 0.81
    },
    {
        "id": 1039,
        "user": "Anita Roy (anita.roy@yahoo.com)",
        "query": "Can I exchange an item for a different size?",
        "response": "Yes, size exchanges are completely free within 30 days of delivery through the 'My Orders' section.",
        "engine": "FAISS Vector RAG",
        "timestamp": "Yesterday, 02:18 PM",
        "status": "Resolved",
        "score": 0.79
    },
    {
        "id": 1038,
        "user": "Vikram Patel (vikram.p@store.com)",
        "query": "What is the delivery time for Bangalore?",
        "response": "Standard shipping takes 3-5 business days. Express shipping is available in 1-2 business days.",
        "engine": "FAISS Vector RAG",
        "timestamp": "18 Oct 2026, 11:30 AM",
        "status": "Resolved",
        "score": 0.76
    }
]

# Users Directory
USERS_LIST = [
    {"id": 1, "name": "Gowtham", "email": "gowtham@store.com", "role": "Customer", "chats": 14, "orders": 3, "status": "Active", "last_active": "Just now"},
    {"id": 2, "name": "Priya Sharma", "email": "priya.s@gmail.com", "role": "Customer", "chats": 8, "orders": 5, "status": "Active", "last_active": "2 hours ago"},
    {"id": 3, "name": "Rajesh Kumar", "email": "rajesh.k@outlook.com", "role": "Customer", "chats": 5, "orders": 2, "status": "Active", "last_active": "Yesterday"},
    {"id": 4, "name": "Anita Roy", "email": "anita.roy@yahoo.com", "role": "Customer", "chats": 11, "orders": 4, "status": "Active", "last_active": "2 days ago"},
    {"id": 5, "name": "Vikram Patel", "email": "vikram.p@store.com", "role": "Customer", "chats": 3, "orders": 1, "status": "Active", "last_active": "3 days ago"},
    {"id": 6, "name": "Admin User", "email": "admin@store.com", "role": "Administrator", "chats": 42, "orders": 0, "status": "Active", "last_active": "Just now"}
]

# Customer Feedback Ratings
FEEDBACK_LIST = [
    {"id": 1, "user": "Gowtham", "rating": 5, "comment": "Immediate response about return guidelines! Very clear and accurate.", "date": "Today, 10:28 AM"},
    {"id": 2, "user": "Priya Sharma", "rating": 5, "comment": "Tracked my order in 2 seconds. The delivery timeline is super handy.", "date": "Today, 09:15 AM"},
    {"id": 3, "user": "Rajesh Kumar", "rating": 4, "comment": "Answered COD question nicely without having to wait in call queue.", "date": "Yesterday, 04:50 PM"},
    {"id": 4, "user": "Anita Roy", "rating": 5, "comment": "Loved the instant size guide advice.", "date": "Yesterday, 02:22 PM"},
    {"id": 5, "user": "Vikram Patel", "rating": 4, "comment": "Very fast shipping estimate.", "date": "18 Oct 2026, 11:35 AM"}
]

# Order Database
ORDERS_DB = {
    "ORD-78921": {
        "order_id": "ORD-78921",
        "product": "Premium Cotton Classic Shirt (Navy Blue - Size L)",
        "amount": "₹1,499",
        "placed_on": "18 Oct 2026, 11:30 AM",
        "current_status": "Out for Delivery",
        "estimated_delivery": "Today by 6:00 PM",
        "courier": "Express Logistics (Track ID: EXP-88912)",
        "delivery_agent": "Suresh (Ph: +91 98765 43210)",
        "timeline": [
            {"title": "Order Placed", "time": "18 Oct 2026, 11:30 AM", "completed": True},
            {"title": "Packed & Quality Checked", "time": "19 Oct 2026, 09:15 AM", "completed": True},
            {"title": "Shipped from Hub", "time": "19 Oct 2026, 04:00 PM", "completed": True},
            {"title": "Out for Delivery", "time": "20 Oct 2026, 09:45 AM", "completed": True},
            {"title": "Delivered", "time": "Pending", "completed": False}
        ]
    },
    "ORD-54210": {
        "order_id": "ORD-54210",
        "product": "Vintage Denim Jacket (Medium Indigo - Size M)",
        "amount": "₹2,899",
        "placed_on": "19 Oct 2026, 02:15 PM",
        "current_status": "Shipped",
        "estimated_delivery": "Tomorrow by 2:00 PM",
        "courier": "BlueDart (Track ID: BLU-44120)",
        "delivery_agent": "Assigned upon arrival at local hub",
        "timeline": [
            {"title": "Order Placed", "time": "19 Oct 2026, 02:15 PM", "completed": True},
            {"title": "Packed & Quality Checked", "time": "19 Oct 2026, 07:30 PM", "completed": True},
            {"title": "Shipped from Hub", "time": "20 Oct 2026, 06:00 AM", "completed": True},
            {"title": "Out for Delivery", "time": "Pending", "completed": False},
            {"title": "Delivered", "time": "Pending", "completed": False}
        ]
    },
    "ORD-33190": {
        "order_id": "ORD-33190",
        "product": "Slim Fit Chino Trousers (Beige - Size 32)",
        "amount": "₹1,299",
        "placed_on": "14 Oct 2026, 04:20 PM",
        "current_status": "Delivered",
        "estimated_delivery": "Delivered on 17 Oct 2026",
        "courier": "Delhivery Express",
        "delivery_agent": "Delivered and Signed",
        "timeline": [
            {"title": "Order Placed", "time": "14 Oct 2026, 04:20 PM", "completed": True},
            {"title": "Packed & Quality Checked", "time": "15 Oct 2026, 10:00 AM", "completed": True},
            {"title": "Shipped from Hub", "time": "15 Oct 2026, 03:00 PM", "completed": True},
            {"title": "Out for Delivery", "time": "17 Oct 2026, 09:00 AM", "completed": True},
            {"title": "Delivered", "time": "17 Oct 2026, 01:15 PM", "completed": True}
        ]
    }
}

# Initiated Returns Storage
RETURNS_STORAGE = []

@app.route("/")
@app.route("/<path:subpath>")
def index(subpath=""):
    initial_view = "login"
    if "chat" in request.path:
        initial_view = "chat"
    elif "admin/knowledge" in request.path:
        initial_view = "admin-kb"
    elif "admin" in request.path:
        initial_view = "admin-dashboard"
    return render_template("index.html", initial_view=initial_view)

@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json() or {}
    user_query = data.get("query", "").strip()
    api_key = data.get("apiKey") or SYSTEM_SETTINGS.get("gemini_api_key") or None
    model_override = data.get("model") or SYSTEM_SETTINGS.get("ai_model")

    if not user_query:
        return jsonify({"error": "Query cannot be empty"}), 400

    try:
        # Check active AI Model
        effective_key = api_key if model_override in ["gemini_flash", "hybrid"] else None
        response = rag_pipeline.answer_query(user_query, api_key=effective_key)
        
        ANALYTICS_DATA["total_queries"] += 1
        
        # Log to Admin Chat Logs
        new_log = {
            "id": len(CHAT_LOGS) + 1001,
            "user": "Gowtham (gowtham@store.com)",
            "query": user_query,
            "response": response.get("answer", "")[:120] + "...",
            "engine": response.get("engine", "FAISS Vector RAG"),
            "timestamp": datetime.now().strftime("%d %b, %I:%M %p"),
            "status": "Resolved",
            "score": round(response.get("sources", [{}])[0].get("score", 0.8), 2) if response.get("sources") else 0.85
        }
        CHAT_LOGS.insert(0, new_log)

        return jsonify({
            "status": "success",
            "query": user_query,
            "answer": response.get("answer"),
            "sources": response.get("sources", []),
            "engine": response.get("engine", "FAISS RAG"),
            "quick_actions": response.get("quick_actions", []),
            "quick_chips": response.get("quick_chips", []),
            "quick_replies": response.get("quick_replies", [])
        })
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/knowledge", methods=["GET", "POST"])
def knowledge_collection():
    if request.method == "GET":
        try:
            search_query = request.args.get("search", "").strip().lower()
            category = request.args.get("category", "").strip()
            status = request.args.get("status", "").strip()
            page = int(request.args.get("page", 1))
            limit = int(request.args.get("limit", 5))

            docs = rag_pipeline.docs

            # Filtering
            if search_query:
                docs = [
                    d for d in docs
                    if search_query in d.get("title", "").lower() 
                    or search_query in d.get("category", "").lower()
                    or search_query in d.get("question", "").lower()
                    or search_query in d.get("answer", "").lower()
                ]

            if category and category != "All Categories":
                docs = [d for d in docs if d.get("category") == category]

            if status and status != "All Status":
                docs = [d for d in docs if d.get("status", "Active") == status]

            total_entries = len(docs)
            start_idx = (page - 1) * limit
            end_idx = start_idx + limit
            paginated_docs = docs[start_idx:end_idx]

            return jsonify({
                "status": "success",
                "data": paginated_docs,
                "total": total_entries,
                "page": page,
                "limit": limit,
                "total_pages": max(1, (total_entries + limit - 1) // limit)
            })
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500

    elif request.method == "POST":
        try:
            payload = request.get_json() or {}
            title = payload.get("title", "").strip()
            category = payload.get("category", "Policies").strip()
            question = payload.get("question", "").strip()
            answer = payload.get("answer", "").strip()

            if not title or not answer:
                return jsonify({"status": "error", "message": "Title and answer are required"}), 400

            doc_data = {
                "title": title,
                "category": category,
                "question": question or title,
                "answer": answer,
                "topic": payload.get("topic", title),
                "status": payload.get("status", "Active"),
                "has_guide_prompt": bool(payload.get("has_guide_prompt", False))
            }
            created_doc = rag_pipeline.add_document(doc_data)
            return jsonify({"status": "success", "data": created_doc, "message": "Document added & FAISS vector reindexed!"})
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/knowledge/<int:doc_id>", methods=["PUT", "DELETE"])
def knowledge_item(doc_id):
    if request.method == "PUT":
        try:
            payload = request.get_json() or {}
            updated = rag_pipeline.update_document(doc_id, payload)
            if updated:
                return jsonify({"status": "success", "data": updated, "message": "Document updated & FAISS vector refreshed!"})
            return jsonify({"status": "error", "message": "Document not found"}), 404
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500

    elif request.method == "DELETE":
        try:
            success = rag_pipeline.delete_document(doc_id)
            if success:
                return jsonify({"status": "success", "message": f"Document #{doc_id} deleted & vector removed"})
            return jsonify({"status": "error", "message": "Document not found"}), 404
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/stats", methods=["GET"])
def get_stats():
    ANALYTICS_DATA["faqs_count"] = len(rag_pipeline.docs)
    return jsonify({
        "status": "success",
        "data": ANALYTICS_DATA
    })

@app.route("/api/chat-logs", methods=["GET"])
def get_chat_logs():
    return jsonify({
        "status": "success",
        "data": CHAT_LOGS
    })

@app.route("/api/users", methods=["GET"])
def get_users():
    return jsonify({
        "status": "success",
        "data": USERS_LIST
    })

@app.route("/api/feedback", methods=["GET", "POST"])
def feedback():
    if request.method == "GET":
        return jsonify({
            "status": "success",
            "data": FEEDBACK_LIST
        })
    elif request.method == "POST":
        payload = request.get_json() or {}
        new_feedback = {
            "id": len(FEEDBACK_LIST) + 1,
            "user": payload.get("user", "Gowtham"),
            "rating": int(payload.get("rating", 5)),
            "comment": payload.get("comment", "Great customer support experience!"),
            "date": datetime.now().strftime("Today, %I:%M %p")
        }
        FEEDBACK_LIST.insert(0, new_feedback)
        return jsonify({"status": "success", "message": "Thank you for your rating!", "data": new_feedback})

@app.route("/api/settings", methods=["GET", "POST"])
def app_settings():
    global SYSTEM_SETTINGS
    if request.method == "GET":
        return jsonify({
            "status": "success",
            "data": SYSTEM_SETTINGS
        })
    elif request.method == "POST":
        payload = request.get_json() or {}
        SYSTEM_SETTINGS.update(payload)
        return jsonify({
            "status": "success",
            "message": "AI System Settings saved successfully!",
            "data": SYSTEM_SETTINGS
        })

@app.route("/api/orders/<order_id>", methods=["GET"])
def get_order_tracking(order_id):
    order_id_clean = order_id.strip().upper()
    order = ORDERS_DB.get(order_id_clean)
    if not order:
        # Fallback dynamic mock if unknown ID
        order = {
            "order_id": order_id_clean,
            "product": "Apparel Order Item",
            "amount": "₹999",
            "placed_on": "19 Oct 2026",
            "current_status": "In Transit",
            "estimated_delivery": "Within 2 business days",
            "courier": "Standard Logistics (Track: TRK-" + order_id_clean[-4:] + ")",
            "delivery_agent": "Assigned upon dispatch",
            "timeline": [
                {"title": "Order Placed", "time": "19 Oct 2026", "completed": True},
                {"title": "Packed & Quality Checked", "time": "20 Oct 2026", "completed": True},
                {"title": "In Transit", "time": "20 Oct 2026", "completed": True},
                {"title": "Out for Delivery", "time": "Pending", "completed": False},
                {"title": "Delivered", "time": "Pending", "completed": False}
            ]
        }
    return jsonify({
        "status": "success",
        "data": order
    })

@app.route("/api/returns/create", methods=["POST"])
def create_return():
    data = request.get_json() or {}
    order_id = data.get("order_id", "ORD-78921")
    reason = data.get("reason", "Size / Fit issue")
    refund_mode = data.get("refund_mode", "Original Payment Method")
    
    return_id = f"RET-2026-{len(RETURNS_STORAGE) + 1045}"
    return_record = {
        "return_id": return_id,
        "order_id": order_id,
        "reason": reason,
        "refund_mode": refund_mode,
        "status": "Pickup Scheduled",
        "pickup_date": "Tomorrow, 10:00 AM - 01:00 PM",
        "courier": "Reverse Logistics Express",
        "created_at": datetime.now().strftime("%d %b %Y, %I:%M %p")
    }
    RETURNS_STORAGE.append(return_record)
    return jsonify({
        "status": "success",
        "message": f"Return #{return_id} successfully scheduled!",
        "data": return_record
    })

@app.route("/api/support/callback", methods=["POST"])
def request_callback():
    data = request.get_json() or {}
    phone = data.get("phone", "")
    name = data.get("name", "Gowtham")
    topic = data.get("topic", "General Inquiry")
    return jsonify({
        "status": "success",
        "message": f"Callback scheduled for {phone}! A senior human support specialist will call you within 15 minutes."
    })

@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.get_json() or {}
    email = data.get("email", "").strip().lower()
    
    if "admin" in email:
        return jsonify({
            "status": "success",
            "role": "admin",
            "name": "Admin",
            "email": email or "admin@store.com",
            "redirect": "/admin"
        })
    else:
        return jsonify({
            "status": "success",
            "role": "customer",
            "name": "Gowtham",
            "email": email or "gowtham@store.com",
            "redirect": "/chat"
        })

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5003))
    print(f"\n=======================================================")
    print(f"[*] AI Customer Support Agent (All Modals & Models Active)")
    print(f"[*] Server running on: http://localhost:{port}")
    print(f"=======================================================\n")
    app.run(host="0.0.0.0", port=port, debug=False)
