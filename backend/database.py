import sqlite3
from pathlib import Path
from typing import Iterator

DB_PATH = Path(__file__).parent / "app.db"


def get_connection() -> sqlite3.Connection:
    """Return a SQLite connection with row factory for dict-like access."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables and seed minimal dummy data if empty."""
    conn = get_connection()
    cur = conn.cursor()

    # Tables
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            FOREIGN KEY(product_id) REFERENCES products(id)
        );
        """
    )

    # Seed users
    cur.executemany(
        "INSERT OR IGNORE INTO users (username, password, role) VALUES (?, ?, ?)",
        [
            ("admin", "admin123", "admin"),
            ("manager", "manager123", "store_manager"),
            ("analyst", "analyst123", "data_analyst"),
        ],
    )

    # Seed products
    cur.executemany(
        "INSERT OR IGNORE INTO products (id, name, category) VALUES (?, ?, ?)",
        [
            (1, "Bottled Water", "Beverages"),
            (2, "Instant Noodles", "Food"),
            (3, "Hand Sanitizer", "Health"),
            (4, "Energy Drink", "Beverages"),
            (5, "Chips", "Snacks"),
        ],
    )

    # Seed sales data with recent history (last 20 days for better testing)
    existing_sales = cur.execute("SELECT COUNT(*) as c FROM sales").fetchone()["c"]
    if existing_sales == 0:
        sales_rows = []
        base_quantities = {1: 80, 2: 120, 3: 60, 4: 95, 5: 150}
        # Generate data for last 20 days (Sept 20 - Oct 9, 2024)
        for day_offset in range(20, 0, -1):
            if day_offset > 10:
                # September dates
                month = 9
                day = 30 - (20 - day_offset)
            else:
                # October dates
                month = 10
                day = day_offset
            date_str = f"2024-{month:02d}-{day:02d}"
            
            for product_id, base in base_quantities.items():
                # Add some variation to make it realistic
                variation = (day_offset % 7) * 3  # Weekly pattern
                quantity = base + variation + (product_id * 2)
                sales_rows.append((product_id, date_str, quantity))
        
        cur.executemany(
            "INSERT INTO sales (product_id, date, quantity) VALUES (?, ?, ?)",
            sales_rows,
        )

    conn.commit()
    conn.close()


def fetch_all(query: str, params: tuple = ()) -> list[dict]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


def fetch_one(query: str, params: tuple = ()) -> dict | None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    row = cur.fetchone()
    conn.close()
    return dict(row) if row else None


def execute(query: str, params: tuple = ()) -> int:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(query, params)
    conn.commit()
    last_id = cur.lastrowid
    conn.close()
    return last_id


def yield_conn() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency that yields a connection."""
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()
