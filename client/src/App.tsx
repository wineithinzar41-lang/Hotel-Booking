import { Link, Route, Routes } from 'react-router-dom';
import { PublicLayout, AdminLayout } from './layouts/Layouts';
import { RequireAuth, RequirePermission, RequireStaff } from './components/guards';
import { HomePage } from './pages/public/Home';
import { RoomsPage } from './pages/public/Rooms';
import { RoomDetailPage } from './pages/public/RoomDetail';
import { AboutPage } from './pages/public/About';
import { ReviewsPage } from './pages/public/Reviews';
import { ContactPage } from './pages/public/Contact';
import { BookingPage } from './pages/public/Booking';
import { BookingConfirmationPage } from './pages/public/BookingConfirmation';
import { SandboxPaymentPage } from './pages/public/SandboxPayment';
import { LoginPage } from './pages/auth/Login';
import { RegisterPage } from './pages/auth/Register';
import { ForgotPasswordPage } from './pages/auth/ForgotPassword';
import { ResetPasswordPage } from './pages/auth/ResetPassword';
import { MyBookingsPage } from './pages/account/MyBookings';
import { AccountBookingDetailPage } from './pages/account/BookingDetail';
import { NotificationsPage } from './pages/account/Notifications';
import { ProfilePage } from './pages/account/Profile';
import { AdminDashboardPage } from './pages/admin/Dashboard';
import { AdminBookingsPage } from './pages/admin/AdminBookings';
import { AdminBookingDetailPage } from './pages/admin/AdminBookingDetail';
import { AdminRoomTypesPage } from './pages/admin/RoomTypes';
import { AdminRoomTypeFormPage } from './pages/admin/RoomTypeForm';
import { AdminRoomsPage } from './pages/admin/Rooms';
import { AdminCustomersPage } from './pages/admin/Customers';
import { AdminCustomerDetailPage } from './pages/admin/CustomerDetail';
import { AdminPaymentsPage } from './pages/admin/Payments';
import { AdminReportsPage } from './pages/admin/Reports';
import { AdminStaffPage } from './pages/admin/Staff';
import { AdminRolesPage } from './pages/admin/Roles';
import { AdminSettingsPage } from './pages/admin/Settings';
import { AdminAuditLogsPage } from './pages/admin/AuditLogs';

function NotFoundPage() {
  return (
    <div className="section flex min-h-[50vh] flex-col items-center justify-center py-16 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 font-serif text-4xl text-navy-900">Page not found</h1>
      <p className="mt-3 max-w-md text-sm text-navy-500">
        The page you are looking for may have been moved or no longer exists.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/" className="btn-primary">Back to home</Link>
        <Link to="/rooms" className="btn-outline">Explore rooms</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/rooms" element={<RoomsPage />} />
        <Route path="/rooms/:slug" element={<RoomDetailPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/reviews" element={<ReviewsPage />} />
        <Route path="/contact" element={<ContactPage />} />

        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route path="/booking" element={<RequireAuth><BookingPage /></RequireAuth>} />
        <Route path="/booking/confirmation/:id" element={<RequireAuth><BookingConfirmationPage /></RequireAuth>} />
        <Route path="/sandbox-payment/:paymentId" element={<RequireAuth><SandboxPaymentPage /></RequireAuth>} />

        <Route path="/my-bookings" element={<RequireAuth><MyBookingsPage /></RequireAuth>} />
        <Route path="/my-bookings/:id" element={<RequireAuth><AccountBookingDetailPage /></RequireAuth>} />
        <Route path="/account/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
        <Route path="/account/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="/admin" element={<RequireStaff><AdminLayout /></RequireStaff>}>
        <Route index element={<RequirePermission permission="dashboard.view"><AdminDashboardPage /></RequirePermission>} />
        <Route path="bookings" element={<RequirePermission permission="bookings.view"><AdminBookingsPage /></RequirePermission>} />
        <Route path="bookings/:id" element={<RequirePermission permission="bookings.view"><AdminBookingDetailPage /></RequirePermission>} />
        <Route path="room-types" element={<RequirePermission permission="rooms.view"><AdminRoomTypesPage /></RequirePermission>} />
        <Route path="room-types/new" element={<RequirePermission permission="rooms.create"><AdminRoomTypeFormPage /></RequirePermission>} />
        <Route path="room-types/:id" element={<RequirePermission permission="rooms.view"><AdminRoomTypeFormPage /></RequirePermission>} />
        <Route path="rooms" element={<RequirePermission permission="rooms.view"><AdminRoomsPage /></RequirePermission>} />
        <Route path="customers" element={<RequirePermission permission="customers.view"><AdminCustomersPage /></RequirePermission>} />
        <Route path="customers/:id" element={<RequirePermission permission="customers.view"><AdminCustomerDetailPage /></RequirePermission>} />
        <Route path="payments" element={<RequirePermission permission="payments.view"><AdminPaymentsPage /></RequirePermission>} />
        <Route path="reports" element={<RequirePermission permission="reports.view"><AdminReportsPage /></RequirePermission>} />
        <Route path="staff" element={<RequirePermission permission="staff.view"><AdminStaffPage /></RequirePermission>} />
        <Route path="roles" element={<RequirePermission permission="roles.manage"><AdminRolesPage /></RequirePermission>} />
        <Route path="settings" element={<RequirePermission permission="settings.manage"><AdminSettingsPage /></RequirePermission>} />
        <Route path="audit-logs" element={<RequirePermission permission="audit_logs.view"><AdminAuditLogsPage /></RequirePermission>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
