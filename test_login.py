"""Simple script to test login with test users."""
import requests
import time
import sys

# Wait for server to be ready
print("Waiting for server to start...")
for i in range(10):
    try:
        response = requests.get("http://localhost:8000/health", timeout=2)
        if response.status_code == 200:
            print("[OK] Backend server is running")
            break
    except:
        time.sleep(1)
else:
    print("[ERROR] Backend server not responding")
    sys.exit(1)

# Test login with all test users
test_users = [
    ("admin", "admin123", "admin"),
    ("manager", "manager123", "store_manager"),
    ("analyst", "analyst123", "data_analyst"),
]

print("\n" + "="*50)
print("Testing Login with Test Users")
print("="*50 + "\n")

for username, password, expected_role in test_users:
    try:
        response = requests.post(
            "http://localhost:8000/auth/login",
            json={"username": username, "password": password},
            timeout=5
        )
        if response.status_code == 200:
            data = response.json()
            role = data.get("role", "N/A")
            status = "[OK]" if role == expected_role else "[FAIL]"
            print(f"{status} {username:12} / {password:12} -> Role: {role}")
            if role != expected_role:
                print(f"  Expected: {expected_role}, Got: {role}")
        else:
            print(f"[FAIL] {username:12} / {password:12} -> Failed: {response.status_code}")
    except Exception as e:
        print(f"[ERROR] {username:12} / {password:12} -> Error: {str(e)}")

print("\n" + "="*50)
print("Login tests completed!")
print("="*50)
print("\nYou can now sign in at: http://localhost:5173")
print("\nTest credentials:")
print("  - admin / admin123 (Admin)")
print("  - manager / manager123 (Store Manager)")
print("  - analyst / analyst123 (Data Analyst)")
