import type { ReactNode } from 'react'
import { Card, IconBadge } from '@/components/ui'

interface FeatureCardProps {
  icon: ReactNode
  title: string
  description: string
}

export function FeatureCard({ icon, title, description }: FeatureCardProps) {
  return (
    <Card className="flex flex-col gap-3 text-start">
      <IconBadge>{icon}</IconBadge>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="leading-relaxed text-ink-muted">{description}</p>
    </Card>
  )
}
