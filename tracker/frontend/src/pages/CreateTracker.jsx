import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../hooks/useApi.js'
import { flattenTree } from '../lib/catalog.js'
import TrackerForm from '../components/TrackerForm.jsx'

// "New tracker / new category". Everything created here is shared with all
// users; a user hides what they don't want from the Me tab. Reached via
// /new?parent=<slug> — the parent is prefilled from wherever the "+ New" tile
// was tapped (none at root).
export default function CreateTracker() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const parentSlug = params.get('parent') || ''
  const catalog = useApi('/event-types?include=all')
  const parent = useMemo(() => {
    if (!parentSlug) return null
    return flattenTree(catalog.data || []).find((n) => n.slug === parentSlug) || null
  }, [catalog.data, parentSlug])

  async function create({ name, icon, isCategory, fields }) {
    await api.post('/event-types', {
      parentSlug: parentSlug || null,
      name,
      icon,
      isCategory,
      properties: fields.map((f, i) => ({
        name: f.name,
        presetSlug: f.presetSlug,
        required: f.required,
        sortOrder: i,
      })),
    })
    navigate('/', { replace: true })
  }

  return <TrackerForm title="New" parentName={parent?.name} onSave={create} />
}
