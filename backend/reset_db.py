"""Simple script to reset the database with fresh test data."""
import os
from pathlib import Path
from database import DB_PATH, init_db

if __name__ == "__main__":
    if DB_PATH.exists():
        os.remove(DB_PATH)
        print(f"Deleted existing database: {DB_PATH}")
    init_db()
    print("Database reset with fresh test data!")
    print("\nTest users:")
    print("  - admin / admin123 (admin)")
    print("  - manager / manager123 (store_manager)")
    print("  - analyst / analyst123 (data_analyst)")
    print("\nProducts: Bottled Water, Instant Noodles, Hand Sanitizer, Energy Drink, Chips")
    print("Sales data: Last 20 days of sales history for all products")
