import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LiveScreen } from './LiveScreen'

describe('LiveScreen', () => {
  it('renders heart rate, steps, connection status, and battery', () => {
    render(
      <LiveScreen
        viewState={{
          currentHr: 74,
          todaySteps: 3214,
          batteryPercent: 82,
          connectionStatus: 'connected',
        }}
      />,
    )

    expect(screen.getByText('74')).toBeInTheDocument()
    expect(screen.getByText('3,214')).toBeInTheDocument()
    expect(screen.getByText('steps today')).toBeInTheDocument()
    expect(screen.getByText('Connected')).toBeInTheDocument()
    expect(screen.getByText('82%')).toBeInTheDocument()
  })

  it('shows a placeholder before the first reading arrives', () => {
    render(
      <LiveScreen
        viewState={{
          currentHr: null,
          todaySteps: 0,
          batteryPercent: null,
          connectionStatus: 'connecting',
        }}
      />,
    )

    expect(screen.getByText('--')).toBeInTheDocument()
    expect(screen.getByText('Connecting…')).toBeInTheDocument()
  })
})
