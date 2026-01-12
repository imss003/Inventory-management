from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import List

from database import execute, fetch_all, fetch_one, init_db

# Initialize database with dummy data
init_db()

app = FastAPI(title="Demand Forecasting Platform", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    username: str
    password: str


class UserCreate(BaseModel):
    username: str
    password: str
    role: str


class UserUpdateRole(BaseModel):
    role: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/auth/login")
def login(payload: LoginRequest):
    """Simple username/password check against SQLite table."""
    user = fetch_one(
        "SELECT id, username, role FROM users WHERE username=? AND password=?",
        (payload.username, payload.password),
    )
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return user


@app.get("/products")
def list_products():
    return fetch_all("SELECT id, name, category FROM products")


@app.get("/sales/{product_id}")
def list_sales(product_id: int):
    return fetch_all(
        "SELECT date, quantity FROM sales WHERE product_id=? ORDER BY date ASC",
        (product_id,),
    )


@app.get("/forecast/{product_id}")
def forecast(product_id: int):
    """Return past sales and dummy forecast extending the last value upward."""
    history = fetch_all(
        "SELECT date, quantity FROM sales WHERE product_id=? ORDER BY date ASC",
        (product_id,),
    )
    if not history:
        raise HTTPException(status_code=404, detail="Product history not found")

    last_quantity = history[-1]["quantity"]
    last_date = history[-1]["date"]
    # Parse last date and generate next 7 days
    from datetime import datetime, timedelta
    last_dt = datetime.strptime(last_date, "%Y-%m-%d")
    
    predicted = []
    for i in range(1, 8):  # Next 7 days
        future_dt = last_dt + timedelta(days=i)
        predicted.append(
            {
                "date": future_dt.strftime("%Y-%m-%d"),
                "quantity": int(last_quantity * (1 + 0.05 * i)),  # Slight upward trend
            }
        )

    return {"actual": history, "predicted": predicted}


@app.get("/inventory")
def inventory_view():
    """Provide simple KPI values and status labels for all products."""
    products = fetch_all("SELECT id, name FROM products")
    # Dummy inventory data mapped to products
    inventory_map = {
        "Bottled Water": {"reorder_level": 70, "safety_stock": 40, "current_stock": 85},
        "Instant Noodles": {"reorder_level": 110, "safety_stock": 50, "current_stock": 95},
        "Hand Sanitizer": {"reorder_level": 55, "safety_stock": 30, "current_stock": 45},
        "Energy Drink": {"reorder_level": 60, "safety_stock": 35, "current_stock": 72},
        "Chips": {"reorder_level": 90, "safety_stock": 45, "current_stock": 38},  # Critical status
    }
    
    kpis = []
    for prod in products:
        name = prod["name"]
        data = inventory_map.get(name, {"reorder_level": 50, "safety_stock": 25, "current_stock": 60})
        item = {
            "product": name,
            "reorder_level": data["reorder_level"],
            "safety_stock": data["safety_stock"],
            "current_stock": data["current_stock"],
        }
        stock = item["current_stock"]
        if stock >= item["reorder_level"]:
            item["status"] = "Safe"
        elif stock >= item["safety_stock"]:
            item["status"] = "Warning"
        else:
            item["status"] = "Critical"
        kpis.append(item)
    return kpis


@app.get("/status")
def status_tracker():
    """Return a simple static flow for Uploaded -> Cleaned -> Forecasted."""
    return [
        {"label": "Uploaded", "state": "done"},
        {"label": "Cleaned", "state": "done"},
        {"label": "Forecasted", "state": "pending"},
    ]


@app.get("/reports")
def reports():
    return [
        {"title": "Weekly Demand Snapshot", "created": "2024-10-10"},
        {"title": "Inventory Compliance", "created": "2024-10-05"},
    ]


@app.get("/users")
def list_users():
    return fetch_all("SELECT id, username, role FROM users ORDER BY id ASC")


@app.post("/users")
def add_user(user: UserCreate):
    user_id = execute(
        "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
        (user.username, user.password, user.role),
    )
    return {"id": user_id, "username": user.username, "role": user.role}


@app.delete("/users/{user_id}")
def delete_user(user_id: int):
    execute("DELETE FROM users WHERE id=?", (user_id,))
    return {"deleted": user_id}


@app.put("/users/{user_id}/role")
def update_user_role(user_id: int, payload: UserUpdateRole):
    execute("UPDATE users SET role=? WHERE id=?", (payload.role, user_id))
    return {"id": user_id, "role": payload.role}


@app.get("/export/pdf")
def export_pdf():
    """Generate a dummy PDF report on the fly."""
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas

    tmp = NamedTemporaryFile(delete=False, suffix=".pdf")
    c = canvas.Canvas(tmp.name, pagesize=letter)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(72, 720, "Demand Forecasting Platform")
    c.setFont("Helvetica", 11)
    c.drawString(72, 700, "This is a dummy PDF report with placeholder numbers.")
    y = 670
    lines = [
        "• Total SKUs: 3",
        "• Avg. Forecast Lift: +12%",
        "• Next Week Reorders: 2 items",
    ]
    for line in lines:
        c.drawString(90, y, line)
        y -= 18
    c.showPage()
    c.save()
    return FileResponse(
        tmp.name,
        filename="report.pdf",
        media_type="application/pdf",
    )


@app.post("/reset-db")
def reset_database():
    """Reset database with fresh test data (for testing only)."""
    import os
    db_path = Path(__file__).parent / "app.db"
    if db_path.exists():
        os.remove(db_path)
    init_db()
    return {"message": "Database reset successfully"}
