import { useEffect, useId, useState } from 'react'
import avatarEditIcon from '@/assets/icons/avatar-edit.svg'
import calendarIcon from '@/assets/icons/calendar-small.svg'
import clockIcon from '@/assets/icons/clock.svg'
import rubleIcon from '@/assets/icons/ruble.svg'
import videoIcon from '@/assets/icons/video.svg'
import { MEETING_FORMATS, TIMEZONES, WEEKDAYS, cleanSkills, yearsLabel } from './editOptions'
import { EditCard, ErrorText, Field, Select, SkillRows, TextInput, ToggleChips } from './ProfileEdit'
import { useProfileOptions } from './profileOptions'
import { useServerSave } from './useServerSave'
import editStyles from './ProfileEdit.module.css'
import { Section, SkillPairs, type SkillLevel } from './ProfileParts'
import styles from './Profile.module.css'

const EDIT = { label: 'Редактировать', icon: 'edit' as const }

// ---------- Личные данные ----------

export type PersonalData = {
  firstName: string
  lastName: string
  age: string
  status: string
  university: string
  specialty: string
  city: string
  about: string
}

const ABOUT_LIMIT = 300

// Фото профиля: показываем выбранный файл сразу
function useObjectUrl(initial: string) {
  const [photo, setPhoto] = useState(initial)
  useEffect(() => () => URL.revokeObjectURL(photo), [photo])
  return [photo, (file: File) => setPhoto(URL.createObjectURL(file))] as const
}

const REQUIRED: (keyof PersonalData)[] = ['firstName', 'lastName', 'age', 'status', 'university', 'city']

type PersonalSectionProps = {
  subtitle: string
  photo: string
  initial: PersonalData
  // Обязательные поля; у ментора нет статуса и вуза на сервере
  required?: (keyof PersonalData)[]
  // Сохранение на сервер вместе с новым фото, если его выбрали
  onSave?: (data: PersonalData, photo: File | null) => Promise<void>
}

export function PersonalSection({ subtitle, photo: initialPhoto, initial, required = REQUIRED, onSave }: PersonalSectionProps) {
  const [data, setData] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<keyof PersonalData, string>>>({})
  const [photo, setPhoto] = useObjectUrl(initialPhoto)
  const [shownPhoto, setShownPhoto] = useState(initialPhoto)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const server = useServerSave()
  const { cities } = useProfileOptions()
  const cityList = useId()

  const set = (key: keyof PersonalData) => (value: string) => setDraft((current) => ({ ...current, [key]: value }))
  const startEditing = () => {
    setDraft(data)
    setErrors({})
    setPhotoFile(null)
    server.reset()
    setEditing(true)
  }

  // Отмена: выбранное в форме фото не сохраняем
  const cancel = () => {
    setEditing(false)
    setPhotoFile(null)
  }

  const save = async () => {
    const next: typeof errors = {}
    for (const key of required) if (!draft[key].trim()) next[key] = 'Заполните поле'
    const age = Number(draft.age)
    if (draft.age && (!Number.isInteger(age) || age < 14 || age > 99)) next.age = 'Возраст от 14 до 99'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    if (onSave && !(await server.run(() => onSave(draft, photoFile)))) return
    setData(draft)
    if (photoFile) setShownPhoto(photo)
    setPhotoFile(null)
    setEditing(false)
  }

  // Фото, выбранное без формы, сохраняем сразу
  const savePhotoNow = async (file: File) => {
    if (onSave && !(await server.run(() => onSave(data, file)))) return
    setShownPhoto(URL.createObjectURL(file))
  }

  const photoInput = (
    <input
      type="file"
      accept="image/png,image/jpeg"
      className={editStyles.hidden}
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        if (editing) {
          setPhoto(file)
          setPhotoFile(file)
        } else void savePhotoNow(file)
      }}
    />
  )

  if (editing) {
    const text = (key: keyof PersonalData, label: string, options: { required?: boolean; optional?: boolean; numeric?: boolean; list?: string } = {}) => (
      <Field label={label} required={options.required} optional={options.optional} error={errors[key]}>
        {(id, describedBy) => (
          <TextInput
            id={id}
            value={draft[key]}
            onChange={set(key)}
            invalid={Boolean(errors[key])}
            describedBy={describedBy}
            inputMode={options.numeric ? 'numeric' : undefined}
            list={options.list}
          />
        )}
      </Field>
    )
    return (
      <EditCard title="Личные данные" subtitle={subtitle} onCancel={cancel} onSave={save}>
        <div className={editStyles.photoRow}>
          <img className={editStyles.photo} src={photoFile ? photo : shownPhoto} alt="Фото профиля" width={84} height={84} />
          <div>
            <label className={editStyles.upload}>
              {photoInput}
              Загрузить фото
            </label>
            <p className={editStyles.photoNote}>JPG или PNG, до 5 МБ. Лицо крупно, хорошее освещение.</p>
          </div>
        </div>
        <div className={`${editStyles.grid} ${editStyles.afterPhoto}`}>
          {text('firstName', 'Имя', { required: true })}
          {text('lastName', 'Фамилия', { required: true })}
          {text('age', 'Возраст', { required: true, numeric: true })}
          {text('status', 'Статус', { required: required.includes('status'), optional: !required.includes('status') })}
          {text('university', 'Вуз', { required: required.includes('university'), optional: !required.includes('university') })}
          {text('specialty', 'Специальность', { optional: true })}
          {text('city', 'Город', { required: true, list: cities.length ? cityList : undefined })}
          {cities.length > 0 && (
            <datalist id={cityList}>
              {cities.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          )}
          <Field label="О себе" optional className={editStyles.wide}>
            {(id) => (
              <>
                <textarea
                  id={id}
                  className={editStyles.input}
                  value={draft.about}
                  maxLength={ABOUT_LIMIT}
                  onChange={(event) => set('about')(event.target.value)}
                />
                <p className={editStyles.counter} aria-live="polite">
                  {draft.about.length}/{ABOUT_LIMIT}
                </p>
              </>
            )}
          </Field>
        </div>
        <ErrorText>{server.error}</ErrorText>
      </EditCard>
    )
  }

  const fields = [
    { label: 'Имя и фамилия', value: `${data.firstName} ${data.lastName}` },
    { label: 'Возраст', value: yearsLabel(data.age) },
    { label: 'Статус', value: data.status },
    { label: 'Образование', value: [data.university, data.specialty].filter(Boolean).join(', ') },
    { label: 'Город', value: data.city },
    { label: 'О себе', value: data.about || '—' },
  ]

  return (
    <Section
      title="Личные данные"
      subtitle={subtitle}
      action={{ ...EDIT, onClick: () => startEditing() }}
      className={styles.personal}
    >
      <div className={styles.personalBody}>
        <div className={styles.photo}>
          <img className={styles.photoImage} src={shownPhoto} alt="Фото профиля" width={100} height={100} />
          <label className={styles.photoEdit}>
            {photoInput}
            <img src={avatarEditIcon} alt="" width={30} height={30} />
            <span className={styles.hidden}>Сменить фото</span>
          </label>
        </div>
        <dl className={styles.fields}>
          {fields.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.value || '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ErrorText>{server.error}</ErrorText>
    </Section>
  )
}

// ---------- Навыки ----------

type SkillsSectionProps = {
  skills: SkillLevel[]
  // Сохранение на сервер; без него правки живут только на экране
  onSave?: (skills: SkillLevel[]) => Promise<void>
}

export function SkillsSection({ skills: initial, onSave }: SkillsSectionProps) {
  const [skills, setSkills] = useState(initial)
  const server = useServerSave()
  const { popularSkills } = useProfileOptions()
  const [draft, setDraft] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string>()
  const title = 'Интересы и навыки'
  const subtitle = 'Области, которые вам интересны и ваши текущие навыки и уровень владения'
  const startEditing = () => {
    setDraft(skills)
    setError(undefined)
    server.reset()
    setEditing(true)
  }

  const save = async () => {
    const next = cleanSkills(draft)
    if (next.length === 0) return setError('Добавьте хотя бы один навык')
    setError(undefined)
    if (onSave && !(await server.run(() => onSave(next)))) return
    setSkills(next)
    setEditing(false)
  }

  if (editing) {
    return (
      <EditCard title={title} subtitle={subtitle} onCancel={() => setEditing(false)} onSave={save}>
        <SkillRows rows={draft} onChange={setDraft} popular={popularSkills} error={error ?? server.error} />
      </EditCard>
    )
  }

  return (
    <Section
      title={title}
      subtitle={subtitle}
      action={{ ...EDIT, onClick: () => startEditing() }}
      className={styles.skills}
    >
      <SkillPairs skills={skills} />
    </Section>
  )
}

// ---------- Доступность ----------

export type AvailabilityData = {
  days: string[]
  from: string
  to: string
  timezone: string
  formats: string[]
  city: string
  // Часов в неделю из анкеты, если есть
  hours?: string
  // Только у ментора
  priceModel?: string
  price?: string
}

function priceLabel(data: AvailabilityData) {
  if (data.priceModel === 'Бесплатно') return 'Бесплатно'
  const unit: Record<string, string> = {
    'За час': '1 час',
    'За сессию': '1 сессия',
    'Пакет занятий': 'Пакет занятий',
    'Подписка на месяц': '1 месяц',
    'Пакет сессий': 'Пакет сессий',
    Помесячно: '1 месяц',
  }
  return `${unit[data.priceModel ?? ''] ?? data.priceModel} / ${data.price} рублей`
}

type AvailabilityErrors = Partial<Record<'days' | 'time' | 'formats' | 'price', string>>

type AvailabilitySectionProps = {
  subtitle: string
  initial: AvailabilityData
  // Сохранение на сервер; без него правки живут только на экране
  onSave?: (data: AvailabilityData) => Promise<void>
}

export function AvailabilitySection({ subtitle, initial, onSave }: AvailabilitySectionProps) {
  const [data, setData] = useState(initial)
  const server = useServerSave()
  const { priceModels } = useProfileOptions()
  const [draft, setDraft] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [errors, setErrors] = useState<AvailabilityErrors>({})
  const withPrice = initial.priceModel !== undefined
  const startEditing = () => {
    setDraft(data)
    setErrors({})
    server.reset()
    setEditing(true)
  }

  const save = async () => {
    const next: AvailabilityErrors = {}
    if (draft.days.length === 0) next.days = 'Выберите хотя бы один день'
    if (!draft.from || !draft.to || draft.from >= draft.to) next.time = 'Время окончания должно быть позже начала'
    if (draft.formats.length === 0) next.formats = 'Выберите формат'
    if (withPrice && draft.priceModel !== 'Бесплатно' && !(Number(draft.price) > 0)) next.price = 'Укажите цену'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    // Дни храним в порядке недели
    const result = { ...draft, days: WEEKDAYS.filter((day) => draft.days.includes(day)), city: draft.city.trim() }
    if (onSave && !(await server.run(() => onSave(result)))) return
    setData(result)
    setEditing(false)
  }

  if (editing) {
    const patch = (value: Partial<AvailabilityData>) => setDraft((current) => ({ ...current, ...value }))
    return (
      <EditCard title="Доступность" subtitle={subtitle} onCancel={() => setEditing(false)} onSave={save}>
        <p className={editStyles.label}>
          Дни недели<span className={editStyles.star}> *</span>
        </p>
        <ToggleChips label="Дни недели" options={WEEKDAYS} value={draft.days} onChange={(days) => patch({ days })} invalid={Boolean(errors.days)} />
        <ErrorText>{errors.days}</ErrorText>

        <div className={`${editStyles.grid} ${editStyles.afterChips}`}>
          <div>
            <p className={editStyles.label}>
              Время<span className={editStyles.star}> *</span>
            </p>
            <div className={editStyles.timeRange}>
              <TextInput type="time" label="Время с" value={draft.from} onChange={(from) => patch({ from })} invalid={Boolean(errors.time)} />
              <span aria-hidden="true">—</span>
              <TextInput type="time" label="Время до" value={draft.to} onChange={(to) => patch({ to })} invalid={Boolean(errors.time)} />
            </div>
            <ErrorText>{errors.time}</ErrorText>
          </div>
          <Field label="Часовой пояс" required>
            {(id) => <Select id={id} value={draft.timezone} options={TIMEZONES} onChange={(timezone) => patch({ timezone })} />}
          </Field>
          <div>
            <p className={editStyles.label}>
              Формат<span className={editStyles.star}> *</span>
            </p>
            <ToggleChips label="Формат" options={MEETING_FORMATS} value={draft.formats} onChange={(formats) => patch({ formats })} invalid={Boolean(errors.formats)} />
            <ErrorText>{errors.formats}</ErrorText>
          </div>
          <Field label="Город для офлайн-встреч">
            {(id) => <TextInput id={id} value={draft.city} onChange={(city) => patch({ city })} disabled={!draft.formats.includes('Офлайн')} />}
          </Field>
          {withPrice && (
            <>
              <Field label="Модель стоимости" required>
                {(id) => <Select id={id} value={draft.priceModel ?? priceModels[0]} options={priceModels} onChange={(priceModel) => patch({ priceModel })} />}
              </Field>
              <Field label="Цена, ₽" required error={errors.price}>
                {(id, describedBy) => (
                  <TextInput
                    id={id}
                    value={draft.priceModel === 'Бесплатно' ? '' : (draft.price ?? '')}
                    onChange={(price) => patch({ price: price.replace(/\D/g, '') })}
                    inputMode="numeric"
                    disabled={draft.priceModel === 'Бесплатно'}
                    invalid={Boolean(errors.price)}
                    describedBy={describedBy}
                  />
                )}
              </Field>
            </>
          )}
        </div>
        <ErrorText>{server.error}</ErrorText>
      </EditCard>
    )
  }

  const formats = data.formats.map((format) => format.toLowerCase())
  const formatText = data.formats.includes('Офлайн') && data.city
    ? formats.map((format) => (format === 'офлайн' ? `офлайн (${data.city})` : format)).join(', ')
    : formats.join(', ')
  const rows = [
    { icon: calendarIcon, label: 'Дни', value: data.days.join(', ') || 'Не указано' },
    { icon: clockIcon, label: 'Время', value: data.from && data.to ? `${data.from} - ${data.to} (${data.timezone})` : 'Не указано' },
    ...(data.hours ? [{ icon: clockIcon, label: 'Нагрузка', value: data.hours }] : []),
    { icon: videoIcon, label: 'Формат', value: formatText.charAt(0).toUpperCase() + formatText.slice(1) },
    ...(withPrice ? [{ icon: rubleIcon, label: 'Модель стоимости и цена', value: priceLabel(data) }] : []),
  ]

  return (
    <Section
      title="Доступность"
      subtitle={subtitle}
      action={{ ...EDIT, onClick: () => startEditing() }}
      className={styles.availability}
    >
      <dl className={styles.availabilityList}>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>
              <img src={row.icon} alt="" width={20} height={20} />
              {row.label}
            </dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
