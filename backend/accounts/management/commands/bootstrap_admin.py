import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create the initial LMS superuser from deployment environment variables."

    def handle(self, *args, **options):
        User = get_user_model()
        if User.objects.filter(is_superuser=True).exists():
            self.stdout.write("An administrator already exists; bootstrap skipped.")
            return

        username = os.environ.get("BOOTSTRAP_ADMIN_USERNAME", "").strip()
        password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")
        if not username or not password:
            raise CommandError(
                "Set BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD in the "
                "deployment environment before creating the first administrator."
            )
        if User.objects.filter(username=username).exists():
            raise CommandError(
                f"Username {username!r} already belongs to a non-superuser account. "
                "Choose a different bootstrap username."
            )

        admin = User(username=username, is_staff=True, is_superuser=True)
        try:
            validate_password(password, user=admin)
        except ValidationError as error:
            raise CommandError(
                "The bootstrap password does not meet the configured password "
                f"requirements: {' '.join(error.messages)}"
            ) from error

        User.objects.create_superuser(username=username, password=password)
        self.stdout.write(self.style.SUCCESS(f"Created administrator {username!r}."))
