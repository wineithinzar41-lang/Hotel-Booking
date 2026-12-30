# 🏨 LuxeStay – Luxury Hotel Booking & Management System


## 📖 About The Project

**LuxeStay** is a modern full-stack luxury hotel booking and management system designed to provide a seamless hotel reservation experience for customers while offering powerful hotel management capabilities for hotel owners and administrators.

The platform combines an elegant customer-facing website with a comprehensive administrative dashboard, allowing hotel operations to be managed through a centralized digital system.

Customers can explore hotel rooms, check availability, make reservations, manage their bookings, and choose between online payments and pay-at-hotel options.

On the administration side, hotel owners can manage rooms, reservations, customers, payments, staff accounts, roles, and permissions through a secure dashboard.

One of the key features of LuxeStay is its **Dynamic Multi-Admin Management System**, which allows hotel owners to create multiple administrator accounts and assign custom roles and permissions according to their operational requirements.

The platform also supports **English and Myanmar languages**, making it suitable for both local and international customers.

> Project Goal: Build a scalable, secure, responsive, and commercially practical hotel management platform with a premium user experience.

---

## ✨ Key Features

### 1. Customer Website

A premium and responsive hotel booking experience.

- Modern luxury hotel homepage.
- Hotel introduction and information.
- Room and suite listings.
- Detailed room information.
- High-quality room image galleries.
- Room availability search.
- Check-in and check-out date selection.
- Guest and room selection.
- Online room reservations.
- Booking confirmation.
- Customer registration and login.
- Customer profile management.
- Personal booking history.
- Booking cancellation.
- Customer reviews and ratings.
- Contact and inquiry functionality.

### 2. Advanced Booking Management

A booking engine designed to manage hotel reservations efficiently.

- Real-time room availability checking.
- Booking reference generation.
- Automatic price calculation.
- Check-in and check-out management.
- Booking status tracking.
- Booking history.
- Reservation cancellation.
- Guest information management.
- Prevention of overlapping reservations.
- Server-side booking validation.

### 3. Dynamic Multi-Admin Management

A flexible administration system that allows hotel owners to manage multiple staff and administrator accounts.

- Create multiple administrator accounts.
- Edit administrator information.
- Activate and deactivate accounts.
- Assign roles to administrators.
- Create custom roles.
- Assign granular permissions.
- Update role permissions.
- Manage staff access.
- Track administrative activities.
- Protect owner-level privileges.

### 4. Role-Based Access Control (RBAC)

A permission-based authorization system.

Default roles:

| Role | Responsibilities |
|---|---|
| Owner | Complete system control |
| Manager | Hotel operations management |
| Receptionist | Booking and guest management |
| Accountant | Payment and financial management |
| Custom Admin | Owner-defined responsibilities |

Example permissions:

- `rooms.view`
- `rooms.create`
- `rooms.update`
- `rooms.delete`
- `bookings.view`
- `bookings.manage`
- `payments.manage`
- `staff.create`
- `roles.manage`
- `reports.view`
- `settings.manage`

Permissions are enforced on the backend to protect sensitive operations.

### 5. Payment Management

Support for two reservation payment methods.

**Pay at Hotel**
- Reserve rooms without online payment.
- Record payment at reception.
- Track unpaid and paid reservations.

**Online Payment**
- Payment provider integration architecture.
- Transaction tracking.
- Payment verification.
- Webhook processing.
- Payment failure handling.
- Refund management.

Actual online payment availability depends on the configured payment provider and credentials.

### 6. Admin Dashboard

A centralized dashboard for managing hotel operations.

- Booking statistics.
- Revenue overview.
- Room occupancy information.
- Available room statistics.
- Today's check-ins.
- Today's check-outs.
- Recent reservations.
- Customer management.
- Room management.
- Payment management.
- Staff management.
- Role and permission management.
- Revenue reports.
- Booking reports.
- Audit logs.
- Hotel configuration.

### 7. Bilingual Language Support

LuxeStay supports:

- 🇬🇧 English
- 🇲🇲 Myanmar

The language system is designed to support translated user interfaces and bilingual hotel content.

### 8. Responsive Design

Designed for:

- Desktop computers.
- Laptops.
- Tablets.
- Mobile devices.

The interface follows a modern luxury visual direction with elegant typography, premium photography, consistent spacing, and accessible user interactions.

---

## 🛠️ Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Tailwind CSS | Styling |
| Vite | Development and build tooling |
| React Router | Client-side routing |
| TanStack Query | Server state management |
| React Hook Form | Form management |
| Zod | Data validation |
| React i18next | Internationalization |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | Backend framework |
| TypeScript | Type-safe development |
| REST API | Client-server communication |
| JWT | Authentication |
| RBAC | Authorization |
| Prisma ORM | Database access |

### Database

- PostgreSQL
- Prisma ORM
- Relational database architecture
- Database migrations
- Seed data

### Additional Tools

- Git & GitHub
- Cloudinary for image storage
- Socket.IO for real-time communication where needed
- Vitest for unit testing
- Supertest for API testing
- Playwright for end-to-end testing

---

## 🏗️ System Architecture

LuxeStay follows a modular full-stack architecture.

```text
                 LUXESTAY PLATFORM
                        |
          +-------------+-------------+
          |                           |
     CUSTOMER WEBSITE            ADMIN DASHBOARD
          |                           |
          +-------------+-------------+
                        |
                   REST API
                        |
                EXPRESS SERVER
                        |
          +-------------+-------------+
          |             |             |
       AUTH API     BOOKING API    ADMIN API
          |             |             |
          +-------------+-------------+
                        |
                  SERVICE LAYER
                        |
          +-------------+-------------+
          |             |             |
      AUTH SERVICE  BOOKING SERVICE  PAYMENT
          |             |             |
          +-------------+-------------+
                        |
                  PRISMA ORM
                        |
                   POSTGRESQL
```

### Project Structure

```text
LuxeStay/
│
├── client/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── rooms/
│   │   │   ├── booking/
│   │   │   ├── payment/
│   │   │   ├── customer/
│   │   │   └── admin/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── i18n/
│   │   └── types/
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── modules/
│   │   ├── middlewares/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── routes/
│   │   ├── validators/
│   │   ├── utils/
│   │   └── app.ts
│   │
│   ├── prisma/
│   │   └── schema.prisma
│   │
│   └── package.json
│
├── docs/
├── .gitignore
├── package.json
└── README.md
```

*The structure above represents the intended architecture; individual directories may evolve during development.*

---

## 🗄️ Database Design

The system uses a relational database structure to maintain data consistency and support scalable hotel operations.

Main database entities include:

| Model | Description |
|---|---|
| User | Customer and staff accounts |
| Role | System roles |
| Permission | Granular permissions |
| UserRole | User-role relationships |
| RolePermission | Role-permission relationships |
| Hotel | Hotel information |
| HotelSetting | Hotel configuration |
| RoomType | Room categories |
| Room | Individual hotel rooms |
| RoomImage | Room photographs |
| Amenity | Hotel and room facilities |
| Booking | Reservation information |
| BookingRoom | Booking-room relationships |
| Guest | Guest information |
| Payment | Payment transactions |
| Review | Customer reviews |
| Notification | System notifications |
| AuditLog | Administrative activity records |

---

## 🔐 Security

Security is an important part of LuxeStay.

The system is designed around:

- Password hashing.
- JWT-based authentication.
- Access token and refresh token management.
- Role-Based Access Control.
- Backend permission validation.
- Input validation.
- Secure API endpoints.
- Rate limiting.
- CORS configuration.
- HTTP security headers.
- Database access through Prisma.
- Payment webhook verification.
- Administrative audit logging.
- Environment variable protection.

Sensitive credentials must never be committed to the repository.

---

## 🚀 Getting Started

Follow these instructions to run the project locally.

### Prerequisites

Make sure you have installed:

- Node.js (LTS recommended)
- npm
- Git
- PostgreSQL or the project's supported local database runtime

### 1. Clone the Repository

```bash
git clone https://github.com/wineithinzar41-lang/Hotel-Booking.git

cd Hotel-Booking
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create the required environment files based on the provided examples.

```bash
# Backend environment
server/.env

# Frontend environment
client/.env
```

Configure the required values, including:

```env
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secure_secret
```

For the frontend, configure the backend API base URL using the variable name expected by the existing Vite application.

Never use production secrets in development examples.

### 4. Start the Local Database

If using the project's embedded local PostgreSQL script:

```bash
npm run db:local
```

Keep the local database process running.

### 5. Run Database Migrations

```bash
npm run db:deploy
```

### 6. Seed the Database

```bash
npm run db:seed
```

### 7. Start the Backend

From the project root:

```bash
npm run dev -w server
```

### 8. Start the Frontend

Open another terminal:

```bash
npm run dev -w client
```

### 9. Open the Application

Frontend:

```text
http://localhost:5173
```

Backend health endpoint:

```text
http://localhost:4000/api/health
```

*Use the actual environment configuration and package scripts in the repository if they differ from these examples.*

---

## 🔌 API Overview

The backend provides RESTful APIs under:

```text
/api/v1
```

Main API groups:

| Module | Endpoint |
|---|---|
| Authentication | `/auth` |
| Rooms | `/rooms` |
| Bookings | `/bookings` |
| Payments | `/payments` |
| Customers | `/customers` |
| Staff | `/admin/staff` |
| Roles | `/admin/roles` |
| Permissions | `/admin/permissions` |
| Reports | `/admin/reports` |
| Settings | `/admin/settings` |

---

## 🧪 Testing

The project is designed to support automated testing.

Testing tools:

- Vitest
- Supertest
- React Testing Library
- Playwright

Important test scenarios:

- Customer registration and login.
- Room availability checking.
- Booking creation and cancellation.
- Prevention of overlapping reservations.
- Payment status verification.
- Admin account management.
- Custom role creation.
- Permission enforcement.
- Customer and administrator workflows.

---

## 🗺️ Development Roadmap

LuxeStay is developed incrementally.

- [x] Initial monorepo setup
- [x] Frontend and backend scaffolding
- [x] Initial hotel and room seed data
- [ ] Complete database and migration verification
- [ ] Authentication and authorization
- [ ] Dynamic multi-admin management
- [ ] Customer booking experience
- [ ] Room availability engine
- [ ] Booking management
- [ ] Payment integration
- [ ] Admin dashboard
- [ ] Reporting and analytics
- [ ] Complete bilingual support
- [ ] Automated testing
- [ ] Production deployment

*Update these checkboxes according to the actual implementation and test results.*

---

## 🎯 Future Improvements

Potential future enhancements include:

- Email booking confirmations.
- Automated booking notifications.
- Real-time room availability updates.
- Advanced revenue analytics.
- Multi-property support.
- Discount and promotional code management.
- Advanced reporting and data exports.
- Mobile application integration.

---

## 👩‍💻 Developer

**Ei Thinzar Win**

Full-Stack Developer & Networking Engineer

GitHub: [@wineithinzar41-lang](https://github.com/wineithinzar41-lang)

LinkedIn: [Ei Thinzar Win](https://www.linkedin.com/in/ei-thinzar-win-6a55ab39a)

Email: eithinxar@gmail.com

---

## 📄 License

This project is currently developed as a software engineering project.

License and reuse permissions can be defined separately before public distribution.

---

<p align="center">
  <strong>LuxeStay – Where Timeless Elegance Meets Modern Hospitality.</strong>
</p>

<p align="center">
  Built with passion, technology, and attention to detail.
</p>