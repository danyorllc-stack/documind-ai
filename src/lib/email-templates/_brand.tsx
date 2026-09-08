import * as React from 'react'
import { Img, Section, Text } from '@react-email/components'

export const BRAND_LOGO_URL =
  'https://documind.agenticcore.tech/__l5e/assets-v1/47edbc2b-405e-45db-83d1-0514244f35f9/logo.png'
export const BRAND_NAME = 'DocuMind AI'

export const BrandHeader = () => (
  <Section style={{ textAlign: 'center', padding: '8px 0 24px' }}>
    <Img
      src={BRAND_LOGO_URL}
      width="56"
      height="56"
      alt={BRAND_NAME}
      style={{ display: 'inline-block', borderRadius: '12px' }}
    />
    <Text
      style={{
        margin: '10px 0 0',
        fontSize: '14px',
        fontWeight: 600,
        color: '#0f172a',
        letterSpacing: '0.2px',
      }}
    >
      {BRAND_NAME}
    </Text>
  </Section>
)

export const BrandFooter = ({ siteName }: { siteName: string }) => (
  <Text
    style={{
      fontSize: '12px',
      color: '#94a3b8',
      textAlign: 'center' as const,
      margin: '32px 0 0',
    }}
  >
    {siteName} — sent from notify@documind.agenticcore.tech
  </Text>
)
