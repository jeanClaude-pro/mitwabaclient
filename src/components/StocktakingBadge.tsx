import { useTranslation } from 'react-i18next'
import type { StocktakingStatus } from '../lib/types'
import { Badge } from './ui'

const TONE = { DRAFT: 'neutral', IN_PROGRESS: 'warn', PENDING_APPROVAL: 'warn', APPROVED: 'ok', REJECTED: 'danger', CANCELLED: 'neutral' } as const
export function StocktakingBadge({ status }: { status: StocktakingStatus }) { const { t } = useTranslation(); return <Badge tone={TONE[status]}>{t(`stocktaking.status.${status}`)}</Badge> }
