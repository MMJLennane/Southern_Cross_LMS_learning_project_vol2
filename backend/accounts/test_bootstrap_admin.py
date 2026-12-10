import os
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

User = get_user_model()


class BootstrapAdminTests(TestCase):
    @patch.dict(
        os.environ,
        {
            "BOOTSTRAP_ADMIN_USERNAME": "Matt",
            "BOOTSTRAP_ADMIN_PASSWORD": "A-unique-admin-password-2026!",
        },
    )
    def test_creates_admin_with_hashed_password_and_admin_role(self):
        call_command("bootstrap_admin", stdout=StringIO())

        admin = User.objects.get(username="Matt")
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_staff)
        self.assertEqual(admin.role, User.Role.ADMIN)
        self.assertTrue(admin.check_password("A-unique-admin-password-2026!"))
        self.assertNotEqual(admin.password, "A-unique-admin-password-2026!")

    @patch.dict(
        os.environ,
        {
            "BOOTSTRAP_ADMIN_USERNAME": "Matt",
            "BOOTSTRAP_ADMIN_PASSWORD": "A-different-admin-password-2026!",
        },
    )
    def test_existing_admin_password_is_not_changed(self):
        admin = User.objects.create_superuser(
            username="Matt",
            password="Original-admin-password-2026!",
        )

        call_command("bootstrap_admin", stdout=StringIO())

        admin.refresh_from_db()
        self.assertTrue(admin.check_password("Original-admin-password-2026!"))
        self.assertFalse(admin.check_password("A-different-admin-password-2026!"))

    @patch.dict(os.environ, {}, clear=True)
    def test_requires_credentials_when_no_admin_exists(self):
        with self.assertRaisesMessage(CommandError, "Set BOOTSTRAP_ADMIN_USERNAME"):
            call_command("bootstrap_admin", stdout=StringIO())

    @patch.dict(
        os.environ,
        {
            "BOOTSTRAP_ADMIN_USERNAME": "Matt",
            "BOOTSTRAP_ADMIN_PASSWORD": "Password!",
        },
    )
    def test_rejects_a_common_password(self):
        with self.assertRaisesMessage(CommandError, "does not meet"):
            call_command("bootstrap_admin", stdout=StringIO())
