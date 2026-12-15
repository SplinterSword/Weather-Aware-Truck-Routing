import { createElement } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { RouteRequestPage } from '@/features/routing/components/RouteRequestPage'
import { AppLayout } from '@/layouts/AppLayout'
import { ResultsGuard } from './ResultsGuard'

export const router = createBrowserRouter([
  {
    element: createElement(AppLayout),
    children: [
      { index: true, element: createElement(RouteRequestPage) },
      { path: 'results', element: createElement(ResultsGuard) },
      { path: '*', element: createElement(Navigate, { to: '/', replace: true }) },
    ],
  },
])
