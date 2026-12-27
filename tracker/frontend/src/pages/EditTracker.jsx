import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../hooks/useApi.js'
import TrackerForm from '../components/TrackerForm.jsx'

// Edit an existing tracker's name, icon and fields (/edit/:slug). Reached from
// the pencil on its entry screen or the Me tab's tracker list.
export default function EditTracker() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { data: type, error } = useApi(`/event-types/${slug}`)

  async function save({ name, icon, fields, removedIds }) {
    await api.put(`/event-types/${type.id}`, {
      name,
      icon,
      properties: fields.map(({ id, presetSlug, name: fieldName, required }) => ({ id, presetSlug, name: fieldName, required })),
      removedPropertyIds: removedIds,
    })
    navigate(-1)
  }

  if (!type || !type.editable) {
    return (
      <p className="p-[18px] font-body text-[13px] text-ink-3">
        {error ? 'Couldn’t load this tracker.' : type ? 'This tracker can’t be edited.' : 'Loading…'}
      </p>
    )
  }
  return (
    <TrackerForm
      title="Edit tracker"
      editing
      initial={{
        name: type.name,
        icon: type.icon,
        fields: type.properties.map((p) => ({
          id: p.id, presetSlug: p.preset?.slug, name: p.name, required: p.required,
        })),
      }}
      onSave={save}
    />
  )
}
