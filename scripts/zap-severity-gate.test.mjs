import { describe, expect, it } from 'vitest'
import { blockingAlerts } from './zap-severity-gate.mjs'

const report = (riskcode = '3', confidence = '2') => ({
  site: [
    {
      '@name': 'https://staging.example',
      alerts: [
        {
          pluginid: '1',
          riskcode,
          confidence,
          alert: 'Finding',
          instances: [{ uri: 'https://staging.example/private' }],
        },
      ],
    },
  ],
})

describe('ZAP severity gate', () => {
  it.each([null, {}, { site: [] }, { site: [{}] }])(
    'rejects missing or incomplete scan results',
    (incomplete) => {
      expect(() => blockingAlerts(incomplete, [])).toThrow(/ZAP report/)
    },
  )

  it('accepts a scanned site with no alerts', () => {
    expect(blockingAlerts({ site: [{ alerts: [] }] }, [])).toEqual([])
  })
  it('blocks high-risk findings with medium confidence', () => {
    expect(blockingAlerts(report(), [])).toHaveLength(1)
  })

  it('does not block medium-risk or low-confidence findings', () => {
    expect(blockingAlerts(report('2', '3'), [])).toHaveLength(0)
    expect(blockingAlerts(report('3', '1'), [])).toHaveLength(0)
  })

  it('supports explicit unexpired exceptions and rejects expired ones', () => {
    const exception = {
      pluginId: '1',
      urlPattern: '/private$',
      reason: 'verified false positive',
      expires: '2099-01-01',
    }
    expect(blockingAlerts(report(), [exception])).toHaveLength(0)
    expect(() =>
      blockingAlerts(report(), [{ ...exception, expires: '2020-01-01' }]),
    ).toThrow(/Expired/)
  })

  const mixed = (...uris) => ({
    site: [
      {
        '@name': 'https://staging.example',
        alerts: [
          {
            pluginid: '1',
            riskcode: '3',
            confidence: '2',
            alert: 'Finding',
            instances: uris.map((uri) => ({ uri })),
          },
        ],
      },
    ],
  })
  const allowed = {
    pluginId: '1',
    urlPattern: '/allowed$',
    reason: 'verified false positive',
    expires: '2099-01-01',
  }

  it('keeps blocking when only some instances are excepted', () => {
    expect(
      blockingAlerts(
        mixed(
          'https://staging.example/allowed',
          'https://staging.example/admin',
        ),
        [allowed],
      ),
    ).toHaveLength(1)
  })

  it('excepts an alert when every instance matches some exception', () => {
    const other = { ...allowed, urlPattern: '/also-allowed$' }
    expect(
      blockingAlerts(
        mixed(
          'https://staging.example/allowed',
          'https://staging.example/also-allowed',
        ),
        [allowed, other],
      ),
    ).toHaveLength(0)
  })

  it('keeps blocking an alert without instances or for another rule', () => {
    expect(blockingAlerts(mixed(), [allowed])).toHaveLength(1)
    expect(
      blockingAlerts(mixed('https://staging.example/allowed'), [
        { ...allowed, pluginId: '2' },
      ]),
    ).toHaveLength(1)
  })
})
