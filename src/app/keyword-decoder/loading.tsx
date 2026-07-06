import { CardSkeleton, TableSkeleton } from '@/components/ui/Skeleton'
import Layout from '@/components/layout/Layout'
export default function Loading() {
  return <Layout title="Keyword Decoder" badge="Zirve Analizi"><CardSkeleton rows={2} /><TableSkeleton rows={8} /></Layout>
}
