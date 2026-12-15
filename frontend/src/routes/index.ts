import { createElement } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { TripPlannerPage } from '@/features/routing/components/TripPlannerPage'
import { AppLayout } from '@/layouts/AppLayout'

export const router = createBrowserRouter([
  {
    element: createElement(AppLayout),
    children: [
      { index: true, element: createElement(TripPlannerPage) },
      { path: '*', element: createElement(Navigate, { to: '/', replace: true }) },
    ],
  },
])
