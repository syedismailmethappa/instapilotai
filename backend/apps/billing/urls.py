from django.urls import path
from .views import (
    CancelSubscriptionView,
    InvoiceListView,
    PaymentListView,
    PlanListView,
    SubscriptionView,
)

urlpatterns = [
    path("plans/", PlanListView.as_view(), name="billing-plans"),
    path("subscription/", SubscriptionView.as_view(), name="billing-subscription"),
    path("cancel/", CancelSubscriptionView.as_view(), name="billing-cancel"),
    path("payments/", PaymentListView.as_view(), name="billing-payments"),
    path("invoices/", InvoiceListView.as_view(), name="billing-invoices"),
]
