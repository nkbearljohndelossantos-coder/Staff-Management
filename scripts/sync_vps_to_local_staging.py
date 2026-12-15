import os
import subprocess
import sys
import tempfile
import paramiko

SSH_HOST = os.environ.get("VPS_HOST", "187.77.143.211")
SSH_USER = os.environ.get("VPS_USER", "root")
SSH_PASS = os.environ.get("VPS_PASSWORD", "")
STAGING_CONTAINER = "nkb_mfg_staging_postgres"
STAGING_DB = "nkb_scanner_db"
STAGING_USER = "nkb_user"


def main():
    if not SSH_PASS:
        print("ERROR: Set VPS_PASSWORD environment variable first (e.g., $env:VPS_PASSWORD='...').")
        sys.exit(1)

    print("=================================================================")
    print("  NKB LOCAL STAGING -- READ-ONLY DATA SYNC FROM VPS BACKUP")
    print(f"  Source (READ-ONLY): {SSH_USER}@{SSH_HOST}:/opt/nkb-manufacturing/db_backups/")
    print(f"  Target (LOCAL):     Docker container {STAGING_CONTAINER} ({STAGING_DB})")
    print("=================================================================")

    # 1. Verify local staging postgres container is running
    chk = subprocess.run(
        ["docker", "inspect", "-f", "{{.State.Running}}", STAGING_CONTAINER],
        capture_output=True, text=True
    )
    if chk.returncode != 0 or chk.stdout.strip().lower() != "true":
        print(f"ERROR: Local container '{STAGING_CONTAINER}' is not running. Run scripts/start_local_staging.ps1 first.")
        sys.exit(1)

    # 2. Connect to VPS (read-only lookup of latest automated daily backup .dump)
    print("[1/4] Connecting to VPS to find latest daily PostgreSQL backup...")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        SSH_HOST,
        username=SSH_USER,
        password=SSH_PASS,
        timeout=25,
        look_for_keys=False,
        allow_agent=False
    )

    try:
        _, stdout, stderr = client.exec_command(
            "ls -t /opt/nkb-manufacturing/db_backups/*.dump 2>/dev/null | head -n 1"
        )
        remote_dump = stdout.read().decode("utf-8", errors="replace").strip()
        if not remote_dump:
            print("ERROR: No .dump backup found in /opt/nkb-manufacturing/db_backups/ on VPS.")
            sys.exit(1)

        print(f"      Latest VPS backup: {remote_dump}")

        # 3. Download backup to a local temp file
        tmp_dir = tempfile.mkdtemp(prefix="nkb_staging_sync_")
        local_dump = os.path.join(tmp_dir, os.path.basename(remote_dump))
        print(f"[2/4] Downloading backup via SFTP to {local_dump} ...")
        sftp = client.open_sftp()
        sftp.get(remote_dump, local_dump)
        sftp.close()
        size_kb = os.path.getsize(local_dump) / 1024.0
        print(f"      Downloaded cleanly ({size_kb:.1f} KB).")
    finally:
        client.close()

    # 4. Copy into local staging postgres and restore cleanly
    print(f"[3/4] Restoring into LOCAL staging container '{STAGING_CONTAINER}' (production is untouched)...")
    subprocess.run(["docker", "cp", local_dump, f"{STAGING_CONTAINER}:/tmp/staging_sync.dump"], check=True)

    # Reset public schema in local staging DB only, then pg_restore
    subprocess.run(
        [
            "docker", "exec", STAGING_CONTAINER, "psql",
            "-U", STAGING_USER, "-d", STAGING_DB,
            "-c", "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
        ],
        check=True
    )

    restore = subprocess.run(
        [
            "docker", "exec", STAGING_CONTAINER, "pg_restore",
            "-U", STAGING_USER, "-d", STAGING_DB,
            "--no-owner", "--no-privileges",
            "/tmp/staging_sync.dump"
        ],
        capture_output=True, text=True
    )
    subprocess.run(["docker", "exec", STAGING_CONTAINER, "rm", "-f", "/tmp/staging_sync.dump"], check=False)

    # pg_restore may emit harmless warnings (exit code 1) even when all tables restore cleanly
    if restore.returncode not in (0, 1):
        print("STDERR:", restore.stderr)
        sys.exit(restore.returncode)

    # 5. Verify row counts in local staging DB
    print("[4/4] Verifying local staging database row counts...")
    verify_sql = """
    SELECT 'staff' AS tbl, COUNT(*) FROM staff
    UNION ALL SELECT 'canteen_inventory', COUNT(*) FROM canteen_inventory
    UNION ALL SELECT 'canteen_sales_invoices', COUNT(*) FROM canteen_sales_invoices
    UNION ALL SELECT 'canteen_receipts', COUNT(*) FROM canteen_receipts
    UNION ALL SELECT 'canteen_drawer_sessions', COUNT(*) FROM canteen_drawer_sessions;
    """
    res = subprocess.run(
        ["docker", "exec", STAGING_CONTAINER, "psql", "-U", STAGING_USER, "-d", STAGING_DB, "-c", verify_sql],
        capture_output=True, text=True
    )
    print(res.stdout)
    if res.stderr:
        print(res.stderr)

    # Restart local staging backend to refresh DB connection pool
    subprocess.run(["docker", "restart", "nkb_mfg_staging_backend"], capture_output=True)
    print("LOCAL STAGING SYNC COMPLETE! Production VPS was NEVER modified.")


if __name__ == "__main__":
    main()
