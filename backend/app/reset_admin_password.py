"""Local maintenance only: check or securely change the configured administrator."""
import argparse
import getpass
import os

from sqlalchemy import delete, select
from .main import SessionLocal, Admin, AuthSession, hash_password, verify_password


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check the configured password without printing it")
    args = parser.parse_args()
    email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    if not email:
        parser.exit(2, "ADMIN_EMAIL is not configured.\n")
    with SessionLocal() as db:
        admin = db.scalar(select(Admin).where(Admin.email == email))
        if admin is None:
            parser.exit(1, "Configured administrator was not found. Check ADMIN_EMAIL.\n")
        if args.check:
            password = os.getenv("ADMIN_PASSWORD", "")
            if not password or not verify_password(password, admin.password_hash):
                parser.exit(1, "The password in the container environment does not match the saved administrator password.\n")
            print("Configured administrator email and password match the saved account.")
            return
        print(f"Changing password for {email}. Existing sessions for this account will be signed out.")
        if input("Continue? [y/N] ").strip().lower() != "y":
            print("No changes made.")
            return
        password = getpass.getpass("New password (at least 12 characters): ")
        confirmation = getpass.getpass("Confirm new password: ")
        if len(password) < 12 or password != confirmation:
            parser.exit(1, "Passwords did not match or were too short. No changes made.\n")
        admin.password_hash = hash_password(password)
        db.execute(delete(AuthSession).where(AuthSession.admin_id == admin.id))
        db.commit()
        print("Administrator password updated. Use your new password to sign in.")


if __name__ == "__main__":
    main()