from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


# API-level checks for the public registration endpoint and its security constraints.
class RegistrationTests(APITestCase):
    def test_registration_creates_a_student_and_does_not_allow_role_escalation(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "learner",
                "email": "learner@example.com",
                "password": "a-strong-password-123",
                "role": "admin",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["role"], User.Role.STUDENT)
        self.assertFalse(User.objects.get(username="learner").is_staff)

    def test_registration_rejects_short_password(self):
        response = self.client.post(
            "/api/auth/register/",
            {"username": "learner", "password": "short"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)


class AdminUserApiTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username="admin", password="a-strong-password-123", role=User.Role.ADMIN)
        self.student = User.objects.create_user(username="learner", password="a-strong-password-123")

    def test_only_administrators_can_list_accounts(self):
        self.client.force_authenticate(self.student)

        response = self.client.get("/api/admin/users/")

        self.assertEqual(response.status_code, 403)

    def test_admin_user_endpoint_requires_a_jwt(self):
        response = self.client.get("/api/admin/users/")
        self.assertEqual(response.status_code, 401)

        access_token = RefreshToken.for_user(self.admin).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")
        authenticated_response = self.client.get("/api/admin/users/")

        self.assertEqual(authenticated_response.status_code, 200)

    def test_administrator_can_list_accounts_and_change_student_role(self):
        self.client.force_authenticate(self.admin)

        list_response = self.client.get("/api/admin/users/")
        update_response = self.client.patch(
            f"/api/admin/users/{self.student.id}/role/",
            {"role": User.Role.TEACHER},
            format="json",
        )

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["role"], User.Role.TEACHER)
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, User.Role.TEACHER)

    def test_administrator_cannot_assign_admin_role(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.student.id}/role/",
            {"role": User.Role.ADMIN},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_administrator_can_reset_student_password_without_returning_it(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.student.id}/password/",
            {"password": "brand-new-password-456"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("password", response.data)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password("brand-new-password-456"))

    def test_administrator_cannot_reset_an_admin_password(self):
        another_admin = User.objects.create_user(
            username="another-admin",
            password="a-strong-password-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{another_admin.id}/password/",
            {"password": "brand-new-password-456"},
            format="json",
        )

        self.assertEqual(response.status_code, 404)
        another_admin.refresh_from_db()
        self.assertTrue(another_admin.check_password("a-strong-password-123"))

    def test_administrator_cannot_set_a_short_password(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.student.id}/password/",
            {"password": "short"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_administrator_can_delete_a_student_account(self):
        self.client.force_authenticate(self.admin)

        response = self.client.delete(f"/api/admin/users/{self.student.id}/")

        self.assertEqual(response.status_code, 204)
        self.assertFalse(User.objects.filter(id=self.student.id).exists())

    def test_non_administrator_cannot_delete_an_account(self):
        self.client.force_authenticate(self.student)

        response = self.client.delete(f"/api/admin/users/{self.student.id}/")

        self.assertEqual(response.status_code, 403)
        self.assertTrue(User.objects.filter(id=self.student.id).exists())

    def test_administrator_cannot_delete_an_administrator_account(self):
        another_admin = User.objects.create_user(
            username="another-admin",
            password="a-strong-password-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(self.admin)

        response = self.client.delete(f"/api/admin/users/{another_admin.id}/")

        self.assertEqual(response.status_code, 404)
        self.assertTrue(User.objects.filter(id=another_admin.id).exists())
