"""
URL configuration for config project.

The API lives under /api/ (Django Ninja, see config/api.py); the Django
admin remains at /admin/.
"""

from django.contrib import admin
from django.urls import path

from config.api import api

urlpatterns = [
    path("api/", api.urls),
    path("admin/", admin.site.urls),
]
