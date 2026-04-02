import psycopg2

usernames = ["postgres.jtyqoqyrfujwmiefbhba", "postgres"]
passwords = ["[i@mTawanda21]", "i@mTawanda21", "i%40mTawanda21"]

for port in [6543, 5432]:
    for user in usernames:
        for pwd in passwords:
            print(f"Trying port={port}, user={user}, password={pwd}")
            try:
                conn = psycopg2.connect(
                    host="aws-1-eu-central-2.pooler.supabase.com",
                    port=port,
                    dbname="postgres",
                    user=user,
                    password=pwd,
                    sslmode="require"
                )
                print("SUCCESS!")
                conn.close()
                exit(0)
            except Exception as e:
                pass
print("ALL FAILED")
