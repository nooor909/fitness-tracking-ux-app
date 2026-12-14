# Peak Fit Track (PFT)

## Start here · client accounts

From the project folder, use Node.js 24 and run `npm.cmd run web` to preview Welcome, Create account, Sign in and Forgot password. Dependencies are already installed in this workspace. On a new checkout run `npm.cmd ci` first.

### Connect a hosted Supabase project

1. In the **Peak Fit Track** Supabase project, open **Table Editor** and select the **public** schema. For an existing installation through client_account.sql, apply database/dashboard_workflows.sql once to enable the new workflows. For a different, empty Supabase project, open **SQL Editor → New query**, paste and run each file in order: `database/schema.sql`, `database/client_onboarding.sql`, `database/admin_dashboard.sql`, `database/admin_operations.sql`, `database/erd_tables.sql`, `database/erd_attributes.sql`, `database/client_account.sql`, then `database/dashboard_workflows.sql` followed by `supabase/migrations/20261214011535_connect_role_dashboards_notifications_and_payment_reports.sql`. Run each script once. Deploy `supabase/functions/manage-accounts/index.js` to the same project for account operations. The hosted project already has the migration and function.
2. Under Authentication, enable email/password sign-up and **Confirm email**. Set the password minimum to **12 characters** and require **lowercase, uppercase and digits**. Supabase enforces these rules on sign-up and password change, including direct API requests. The app shows the same checks while typing. Supabase Auth hashes passwords and owns credentials. Express and the profile table only handle profile data. Enable leaked-password protection if available on your plan. [Supabase password settings](https://supabase.com/docs/guides/auth/password-security)
3. In Authentication URL Configuration, set the development Site URL to `http://localhost:8081/` and allow that exact redirect URL. Use the actual Expo port and origin if they differ. In Email Templates, replace **Confirm signup** with the contents of `supabase/templates/confirmation.html` and **Reset password** with `supabase/templates/recovery.html`. The signup email contains the code entered in the app. The recovery email opens the password reset screen. [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
4. For your first hosted test, use an email address that belongs to your Supabase team. Configure custom SMTP to send confirmation and reset emails to other clients. [Supabase email delivery](https://supabase.com/docs/guides/auth/auth-smtp)
5. Copy the environment template once if you have no `.env` file.

   ```powershell
   Copy-Item .env.example .env
   ```

   In `.env`, fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the same project's Connect dialog. Keep `EXPO_PUBLIC_API_URL=http://localhost:3001` for web development. The client flow uses the publishable key and each user's access token. Keep any admin secret exclusively in the server environment.
6. Open two terminals in this folder. In the first, run `npm.cmd run api`. In the second, run `npm.cmd run web`. Restart both after editing `.env`. Opening `http://localhost:3001/health` should return `{"status":"ok"}`.

### How account data is saved

- **Authentication → Users** lists account identities. Supabase creates a user ID at sign-up. After email confirmation, a database trigger creates the matching `clients` row with that ID and the sign-up name. Staff roles live in trusted Supabase Auth metadata.
- **Table Editor → client_profiles** shows current profile details and the session reminder preference. Saving onboarding inserts the profile and automatically records the first goal in `goals` and the first BMI reading in `measurements`. Editing the profile updates its current values. The initial goal and measurement records retain their original values.
- On sign-in, the signed-in account gives the app the same user ID. The app can retrieve the completed profile, tracking entries, assigned plans and sessions. Row-level security controls who can read each row. An unfinished onboarding restarts at step one because the existing app saves onboarding when the last step is submitted.
- The schema also contains instructor details, availability, plan items, payments and admin logs. The dashboard uses these tables for plan assignment, appointment requests and simulated checkout.

**Phones.** Run `npm.cmd start -- --lan` on the same network as your phone, or use `npm.cmd start -- --tunnel` for remote bundle access. The native app calls the project's hosted `fitness-api` function over HTTPS. The local Express server is only needed for local web testing. EXPO_PUBLIC_API_URL applies only to web. Redeploy the function when changing shared backend routes. For Expo Go, use a reachable web app as the Supabase Site URL for email links and sign in on the phone after confirming. For an installed native build, allow `fitpath://auth` in Supabase and set `EXPO_PUBLIC_AUTH_REDIRECT_URL=fitpath://auth`. Web sessions persist across reloads. Native sessions live in memory, and completed profiles persist across sign-ins.

**Optional Google sign-in on web.** Enable Google under Supabase Auth providers. Register the Supabase callback URL shown there with Google's OAuth client, enter the Google client ID and secret in Supabase, and allow your app's web origin in the redirect list. Set `EXPO_PUBLIC_GOOGLE_AUTH=true` and restart Expo. A new Google user goes through the same client profile setup. Keep the Google secret in the provider settings. [Google provider setup](https://supabase.com/docs/guides/auth/social-login/auth-google)

### Where to make your first edits

| Change | File |
| --- | --- |
| Colours, welcome illustration, field and button styling | `frontend/views/EntryLayout.tsx` |
| Sign-up, login, confirmation, forgotten and new password screens | `frontend/views/AuthView.tsx` |
| Password checks, Supabase session settings, redirect URLs | `frontend/auth/supabase.ts` |
| Goal choices, measurements, BMI preview, app preferences | `frontend/pages/client/ClientOnboarding.tsx` |
| Choose onboarding or the existing dashboard | `frontend/navigation/Dashboard.tsx` |
| Validate onboarding answers on the server | `backend/controllers/clientProfileController.mjs` |
| Save and retrieve a client profile | `backend/repositories/clientProfileRepository.mjs` |
| Profile columns, calculated BMI, ownership and grants | `database/client_onboarding.sql` |

To change an allowed goal or preference, update the choices on screen, the API validator, and the corresponding database check constraint together. Apply a new SQL change to an installed database.

### Try the full flow

- Choose **Create account**. Enter your name, email and a password. Try a short password first to see the feedback.
- Open the confirmation email, enter its single-use code in the app, and enter your first goal, height in centimetres, weight in kilograms and app focus. For example, 170 cm and 65 kg gives a BMI of 22.5. Saving opens Home. Open Profile to see the saved answers.
- Sign out and sign in again. A completed client opens Home directly. A client who left before saving starts profile setup again.
- Choose **Forgot password?**, follow the emailed link, set a new password and sign in with it. Try reusing the consumed link to check the error state.

`GET /api/profile` returns the signed-in client and their saved profile, or a null profile for unfinished setup. `POST /api/profile/onboarding` uses the verified account ID and returns the stored profile. Repeated submissions return the first successfully saved record. The existing sessions, plans and tracking endpoints continue to use Supabase row-level security.

Run `npm.cmd run typecheck` and `node --test backend/tests/*.test.mjs` for the TypeScript and backend checks.

## Architecture

Use one Expo React Native app, one Node.js API built with Express, and one Supabase Postgres database. The API is a **modular monolith**. Each feature has a clear place in one server that you can start, debug, and deploy as a unit. Clients, fitness coaches, and nutritionists share accounts, plans, and sessions, so duplicating these features in separate apps would make changes harder to keep consistent.

### Where things go

```text
App.tsx                          Expo entry view and authentication state
frontend/
  auth/supabase.ts               Supabase Auth client
  navigation/Dashboard.tsx       Select the dashboard for the verified role
  pages/client/                  Client dashboard and its tabs
  pages/instructor/              Shared fitness coach and nutritionist dashboard
  pages/admin/                   Administrator dashboard entry
  navigation/RolePages.tsx       Shared tab layout and profile
  views/AuthView.tsx             Email sign-up and sign-in
  views/TrackingView.tsx         Record workouts and meals
  views/AdminDashboard.tsx        Audit logs, account management and payment reports
  views/RecordsView.tsx          Display sessions or assigned plans
  services/api.ts                Send authenticated HTTP requests
backend/
  server.mjs                     Start Express and mount middleware
  auth/authenticate.mjs          Verify the bearer token with Supabase
  config/supabase.mjs            Build a database client scoped to the user
  routes/api.mjs                 Match HTTP methods and paths
  controllers/                   Translate HTTP requests and results
  models/                        Define valid entries and the profile shape
  services/trackingService.mjs   Apply the rules for recording an entry
  repositories/                  Read and write rows in Supabase
  tests/api.test.mjs             Check ownership through the HTTP route
database/
  admin_dashboard.sql            Admin-only aggregate query and permissions
  schema.sql                     Tables, constraints, grants and access policies
```

### How MVC works when someone logs lunch

1. **View.** The client enters “Lunch” in Tracking and taps **Log meal**. The screen sends `POST /api/tracking` with a title, kind, and access token.
2. **Route and authentication.** Express verifies the token with Supabase Auth. It gives the controller the verified account ID and a database client carrying that user's token.
3. **Controller.** The controller takes the account ID from the verified session and passes the form to the tracking service.
4. **Model and service.** The service uses the tracking model to trim the title and validate the entry kind and length. These rules apply to every caller.
5. **Repository.** The repository inserts the entry. PostgreSQL checks that the account owns the row. The controller returns HTTP 201 and the view reloads the list.

The **model** includes domain data and its rules. Postgres stores that data and enforces its integrity. The **view** lives on the phone or in the browser. The **controller** lives in Node. Simple read-only queries for sessions and plans can go from controller to repository directly.

### Users and data

All roles use the same sign-in screen. The verified profile selects the dashboard automatically.

| User | Navigation and access in this starter |
| --- | --- |
| Guest | Create an account or sign in with email and password. |
| Client | Home, Tracking, Sessions, Plans, Profile. Record personal workouts and meals, list upcoming booked sessions, and see assigned workout and diet plans. |
| Fitness coach and nutritionist | Home, Sessions, My clients, Plans and Profile. Staff can manage availability, respond to appointments, view linked clients, assign plans and open notifications. |
| Admin | Audit log, Accounts, Payment reports and My profile. Sign out under My profile → Settings. Report dates use Cairo time. |

Supabase Auth owns account identities. New accounts default to the client experience. Set the trusted Auth user's `app_metadata.app_role` to `fitness_coach`, `nutritionist`, or `admin` using a trusted administrative environment. Existing `coach` values map to fitness coach. Both professional roles use identical routes and participant policies. The sign-up form accepts no role. Tab visibility determines navigation. Database row-level security determines data access. Any authenticated user can keep private tracking entries through the API, including a coach.

Sessions link one client and one professional. The existing column name `coach_id` identifies either a fitness coach or a nutritionist. Plans link an author and an assigned client. Participants can read those records. Instructors publish availability from Sessions and assign plans from Plans. Clients can request a slot, receive an instructor response and review their payment and appointment history.

### Design patterns and SOLID

| Principle or pattern | How the project uses it |
| --- | --- |
| Repository | The tracking repository translates `list(ownerId)` and `add(ownerId, entry)` into Supabase queries. The service speaks in workouts and meals. |
| Dependency injection | The route supplies the controller with a service factory. The service receives its repository as an argument. |
| Single responsibility | Changing a title rule affects the model. Changing a query affects its repository. Changing the form affects its view. |
| Open/closed | A goals feature can add its own controller, service, and repository and register its routes. Existing tracking operations keep their behavior. |
| Liskov substitution | An in-memory tracking repository can replace the Supabase repository if it accepts the same arguments, returns equivalent records, and reports failures consistently. |
| Interface segregation | Tracking uses a small two-method repository contract. Its service has no dependency on booking or plan queries. |
| Dependency inversion | Tracking rules depend on the repository contract. The route chooses the concrete Supabase implementation. |

For a new feature, start with the user's action and the data they may access. Define the database policy, then add the query, business rules, HTTP endpoint, and view. Reuse shared screens where roles perform the same action.

## Architecture choices for administration

The project uses a layered modular monolith with MVC across the mobile app and API. It borrows dependency inversion from Clean Architecture. It does not implement all the boundaries of strict Clean Architecture. Tracking demonstrates the full controller, service and repository path. The admin router delegates to the controller and repository. The hosted manage-accounts function independently verifies the caller through Supabase Auth and checks the current admin role before invoking privileged Auth methods.

A module-scoped client gives frontend authentication a single shared instance (the Singleton idea). Backend clients carrying user tokens are created per request. Supabase's chained query methods demonstrate Builder-style construction. Separate custom Singleton and Builder classes would duplicate behavior already provided by the module system and SDK.

The payments table stores simulated checkout results. Payment reports group results by day, currency, method and status. Only paid transactions count toward totals. Configure the Supabase invitation redirect and account activation flow before using email invitations in production.




## Dashboard workflows and design patterns

A coach or nutritionist can edit a professional listing under Profile and publish future appointment slots under Sessions. A client can then review the instructor, choose a slot, and simulate checkout in EGP. Publishing a plan in the directory is opt-in. The plan editor takes the recipient’s registered email. The client can also add either starter plan to their own schedule.

| Pattern | Implementation | Reason |
| --- | --- | --- |
| MVC | backend/models/profile.mjs, backend/controllers/adminController.mjs, frontend/views/AdminDashboard.tsx and AdminOperations.tsx | Keeps role mapping and request validation separate from rendering and confirmations. |
| Adapter | backend/repositories/adminRepository.mjs and supabase/functions/manage-accounts/index.js | Translates account operations into Supabase Auth calls while keeping privileged credentials inside the hosted function. |
| Composition | frontend/navigation/RolePages.tsx, frontend/pages/instructor/InstructorDashboard.tsx and frontend/pages/admin/AdminPages.tsx | Each dashboard supplies its own tabs and reuses navigation, cards, forms and accessibility controls. |
| Repository | backend/repositories/adminRepository.mjs and backend/repositories/workspaceRepository.mjs | Keeps Supabase queries, pagination and row-level access under the caller’s token in one place. |
| Command | backend/routes/workspace.mjs and database/dashboard_workflows.sql | Represents a booking, goal update or rescheduling decision as a named action. The database checks the actor and executes its related writes together. Receipts let retried dashboard actions return their original result. |
| Adapter | frontend/services/paymentSimulation.ts and frontend/views/SessionCheckout.tsx | Maps Card and Wallet to the existing simulated payment methods. Paid bookings need a method and one confirmation. Free bookings only need confirmation. |
| Simple Factory | frontend/services/planCatalog.ts | Builds starter workout and nutrition plans in the same shape consumed by the schedule and detail views. |
| Observer | App.tsx and frontend/services/preferences.ts | The auth subscription updates the session and React context propagates appearance, units and payment preferences to mounted screens. |
| State machine | fitness_private.workflow_appointments in database/dashboard_workflows.sql | Guards each appointment transition using its current status, the acting participant and session time. |
| Unit of Work | fitness_private.workflow_checkout and workflow_appointments in database/dashboard_workflows.sql | Slot reservation, payment outcome and participant notification commit together. A cancelled paid booking also updates the simulated refund in that transaction. |
| Shared instance | frontend/auth/supabase.ts | Provides a single frontend auth client to screens that must observe the same signed-in session. |
 
Run backend/tests/dashboard-workflows.sql in a disposable PostgreSQL database with the project schema installed. The test uses temporary fixture identities inside a rolled-back transaction. It exercises both participant roles, plan assignment, progress logging, a repeated submission, simulated declines, booking, rescheduling and refunds. Production email delivery, mobile-device usability and load targets require separate verification.
