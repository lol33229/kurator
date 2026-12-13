import { createBrowserRouter, Navigate } from 'react-router'
import { RootLayout } from '@/app/RootLayout'
import { AdminLayout } from '@/pages/admin/AdminLayout'
import { ComplaintPage } from '@/pages/admin/complaints/ComplaintPage'
import { ComplaintsPage } from '@/pages/admin/complaints/ComplaintsPage'
import { BotPage } from '@/pages/admin/bot/BotPage'
import { DashboardPage } from '@/pages/admin/dashboard/DashboardPage'
import { KnowledgeEditorPage } from '@/pages/admin/knowledge/KnowledgeEditorPage'
import { KnowledgeItemPage } from '@/pages/admin/knowledge/KnowledgeItemPage'
import { KnowledgePage } from '@/pages/admin/knowledge/KnowledgePage'
import { AdminNewsPage } from '@/pages/admin/news/AdminNewsPage'
import { PairPage } from '@/pages/admin/pairs/PairPage'
import { ReviewsPage } from '@/pages/admin/reviews/ReviewsPage'
import { PairsPage } from '@/pages/admin/pairs/PairsPage'
import { NewsEditorPage } from '@/pages/admin/news/NewsEditorPage'
import { UserProfilePage } from '@/pages/admin/users/UserProfilePage'
import { UsersPage } from '@/pages/admin/users/UsersPage'
import { LandingPage } from '@/pages/landing/LandingPage'
import { LoginPage } from '@/pages/login/LoginPage'
import { MentorSearchPage } from '@/pages/mentors/MentorSearchPage'
import { MenteePage } from '@/pages/mentor/mentee/MenteePage'
import { MenteeRequestPage } from '@/pages/mentor/mentee/MenteeRequestPage'
import { MentorHomePage } from '@/pages/mentor/MentorHomePage'
import { MentorProfilePage } from '@/pages/mentor/profile/MentorProfilePage'
import { MessagesPage } from '@/pages/messages/MessagesPage'
import { NewsArticlePage } from '@/pages/news/NewsArticlePage'
import { NewsPage } from '@/pages/news/NewsPage'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'
import { OnboardingPage } from '@/pages/onboarding/OnboardingPage'
import { NewPasswordPage } from '@/pages/password-reset/NewPasswordPage'
import { ResetRequestPage } from '@/pages/password-reset/ResetRequestPage'
import { ConfirmEmailPage } from '@/pages/register/ConfirmEmailPage'
import { RegisterPage } from '@/pages/register/RegisterPage'
import { SettingsPage } from '@/pages/settings/SettingsPage'
import { StudentProfilePage } from '@/pages/student/profile/StudentProfilePage'
import { StudentHomePage } from '@/pages/student/StudentHomePage'
import { EventsPage } from '@/pages/lists/EventsPage'
import { GoalsPage } from '@/pages/lists/GoalsPage'
import { MyPairsPage } from '@/pages/lists/PairsPage'
import { RequestsPage } from '@/pages/lists/RequestsPage'
import { PagePlaceholder } from '@/shared/ui/PagePlaceholder'

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/password-reset', element: <ResetRequestPage /> },
      // Раньше здесь было «письмо отправлено»; теперь код вводится на следующем шаге
      { path: '/password-reset/sent', element: <Navigate to="/password-reset" replace /> },
      { path: '/password-reset/new', element: <NewPasswordPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/register/confirm', element: <ConfirmEmailPage /> },
      { path: '/onboarding', element: <OnboardingPage /> },
      { path: '/mentors', element: <MentorSearchPage /> },
      { path: '/news', element: <NewsPage /> },
      { path: '/news/:id', element: <NewsArticlePage /> },
      { path: '/messages', element: <MessagesPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/student', element: <StudentHomePage /> },
      { path: '/student/requests', element: <RequestsPage role="mentee" /> },
      { path: '/student/events', element: <EventsPage /> },
      { path: '/student/goals', element: <GoalsPage /> },
      { path: '/student/profile', element: <StudentProfilePage /> },
      { path: '/student/history', element: <MyPairsPage role="mentee" mode="history" /> },
      { path: '/student/reviews', element: <PagePlaceholder title="Отзывы" /> },
      { path: '/mentor', element: <MentorHomePage /> },
      { path: '/mentor/requests', element: <RequestsPage role="mentor" /> },
      { path: '/mentor/requests/:id', element: <MenteeRequestPage /> },
      { path: '/mentor/events', element: <EventsPage /> },
      { path: '/mentor/mentees', element: <MyPairsPage role="mentor" mode="mentees" /> },
      { path: '/mentor/mentees/:id', element: <MenteePage /> },
      { path: '/mentor/profile', element: <MentorProfilePage /> },
      { path: '/mentor/history', element: <MyPairsPage role="mentor" mode="history" /> },
      { path: '/mentor/reviews', element: <PagePlaceholder title="Отзывы" /> },
      // Кабинет куратора — это панель куратора
      { path: '/curator', element: <Navigate to="/admin" replace /> },
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'users', element: <UsersPage /> },
          { path: 'pairs', element: <PairsPage /> },
          { path: 'pairs/:id', element: <PairPage /> },
          { path: 'complaints', element: <ComplaintsPage /> },
          { path: 'complaints/:id', element: <ComplaintPage /> },
          { path: 'reviews', element: <ReviewsPage /> },
          { path: 'users/:id', element: <UserProfilePage /> },
          { path: 'knowledge', element: <KnowledgePage /> },
          { path: 'knowledge/new', element: <KnowledgeEditorPage /> },
          { path: 'knowledge/:id', element: <KnowledgeItemPage /> },
          { path: 'knowledge/:id/edit', element: <KnowledgeEditorPage /> },
          { path: 'news', element: <AdminNewsPage /> },
          { path: 'news/new', element: <NewsEditorPage /> },
          { path: 'news/:id/edit', element: <NewsEditorPage /> },
          { path: 'bot', element: <BotPage /> },
          { path: 'bot/:id', element: <BotPage /> },
        ],
      },
      { path: '*', element: <PagePlaceholder title="Страница не найдена" /> },
    ],
  },
])
