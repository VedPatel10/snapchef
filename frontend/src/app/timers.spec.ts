import { clock, timesIn } from './timers'

it('finds the times in a step', () => {
  expect(timesIn('Fry for 5 to 7 minutes, then rest 30 seconds.')).toEqual([
    { label: '5 min', seconds: 300 },
    { label: '30 sec', seconds: 30 },
  ])
  expect(timesIn('Simmer for 1 hour.')).toEqual([{ label: '1 hour', seconds: 3600 }])
  expect(timesIn('Heat to 200°C and add 2 minced cloves.')).toEqual([])
})

it('shows time left', () => {
  expect(clock(600)).toBe('10:00')
  expect(clock(59.2)).toBe('1:00')
  expect(clock(-3)).toBe('0:00')
})
