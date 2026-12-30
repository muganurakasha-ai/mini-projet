import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'

const pad = value => String(value).padStart(2, '0')

function parseLocalDateTime(value) {
  if (!value || typeof value !== 'string') return null
  const [datePart, timePart = '00:00'] = value.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hours = 0, minutes = 0] = timePart.split(':').map(Number)
  if (![year, month, day, hours, minutes].every(Number.isFinite)) return null
  const result = new Date(year, month - 1, day, hours, minutes, 0, 0)
  if (result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== day) return null
  return result
}

function toLocalDateTime(date, time) {
  return `${format(date, 'yyyy-MM-dd')}T${time || '09:00'}`
}

function parseManualDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim())
  if (!match) return null
  const [, dayText, monthText, yearText] = match
  const day = Number(dayText)
  const month = Number(monthText)
  const year = Number(yearText)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

function timeOnSameDay(value, reference) {
  if (!value || !reference) return undefined
  const valueDate = parseLocalDateTime(value)
  const referenceDate = parseLocalDateTime(reference)
  if (!valueDate || !referenceDate || !isSameDay(valueDate, referenceDate)) return undefined
  return `${pad(referenceDate.getHours())}:${pad(referenceDate.getMinutes())}`
}

export default function DateTimePicker({
  label,
  value,
  onChange,
  min,
  max,
  onValidityChange,
  hint = 'Enter DD/MM/YYYY or choose a date. Time can be typed or selected from the clock.',
}) {
  const rootRef = useRef(null)
  const currentDate = parseLocalDateTime(value) || new Date()
  const currentTime = `${pad(currentDate.getHours())}:${pad(currentDate.getMinutes())}`
  const [dateDraft, setDateDraft] = useState(format(currentDate, 'dd/MM/yyyy'))
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(currentDate))
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    const parsed = parseLocalDateTime(value)
    if (!parsed) {
      setInvalid(true)
      onValidityChange?.(false)
      return
    }
    setDateDraft(format(parsed, 'dd/MM/yyyy'))
    setCalendarMonth(startOfMonth(parsed))
    const minDateTime = min ? parseLocalDateTime(min) : null
    const maxDateTime = max ? parseLocalDateTime(max) : null
    const isValid = (!minDateTime || parsed >= minDateTime) && (!maxDateTime || parsed <= maxDateTime)
    setInvalid(!isValid)
    onValidityChange?.(isValid)
  }, [value, min, max])

  useEffect(() => {
    if (!calendarOpen) return undefined
    const closeOnOutside = event => {
      if (!rootRef.current?.contains(event.target)) setCalendarOpen(false)
    }
    const closeOnEscape = event => {
      if (event.key === 'Escape') setCalendarOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [calendarOpen])

  const days = useMemo(() => {
    const first = startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 1 })
    const last = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 })
    return eachDayOfInterval({ start: first, end: last })
  }, [calendarMonth])

  const minDate = min ? startOfDay(parseLocalDateTime(min) || new Date(min)) : null
  const maxDate = max ? startOfDay(parseLocalDateTime(max) || new Date(max)) : null
  const minTime = timeOnSameDay(value, min)
  const maxTime = timeOnSameDay(value, max)

  const commit = (date, time = currentTime) => {
    const nextValue = toLocalDateTime(date, time)
    const candidate = parseLocalDateTime(nextValue)
    const minDateTime = min ? parseLocalDateTime(min) : null
    const maxDateTime = max ? parseLocalDateTime(max) : null
    const isValid = Boolean(candidate) && (!minDateTime || candidate >= minDateTime) && (!maxDateTime || candidate <= maxDateTime)
    setInvalid(!isValid)
    onValidityChange?.(isValid)
    if (isValid) {
      onChange(nextValue)
      setDateDraft(format(date, 'dd/MM/yyyy'))
    }
    return isValid
  }

  const commitManualDate = draft => {
    const parsed = parseManualDate(draft)
    if (!parsed) {
      setInvalid(true)
      onValidityChange?.(false)
      return false
    }
    return commit(parsed)
  }

  const handleDateTextChange = event => {
    const nextDraft = event.target.value
    setDateDraft(nextDraft)
    if (nextDraft.length === 10) commitManualDate(nextDraft)
    else {
      setInvalid(nextDraft.length > 0)
      onValidityChange?.(false)
    }
  }

  const handleTimeChange = event => {
    const parsed = parseManualDate(dateDraft)
    if (!parsed) {
      setInvalid(true)
      onValidityChange?.(false)
      return
    }
    commit(parsed, event.target.value)
  }

  const chooseDate = date => {
    if (commit(date)) setCalendarOpen(false)
  }

  const isDateDisabled = date => Boolean(
    (minDate && startOfDay(date) < minDate) ||
    (maxDate && startOfDay(date) > maxDate),
  )

  return <div ref={rootRef} className="relative min-w-0">
    {label && <label className="mb-1.5 block text-xs font-semibold text-zinc-700">{label}</label>}
    <div className={`flex min-h-[58px] items-center rounded-xl border bg-white shadow-sm transition focus-within:ring-2 ${invalid ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-100' : 'border-zinc-200 focus-within:border-zinc-400 focus-within:ring-zinc-100'}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2">
        <CalendarDays size={17} className="shrink-0 text-zinc-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <span className="block text-[9px] font-bold uppercase tracking-[.13em] text-zinc-400">Date</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={`${label || 'Reservation'} date, day month year`}
            aria-invalid={invalid}
            placeholder="DD/MM/YYYY"
            pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
            value={dateDraft}
            onChange={handleDateTextChange}
            onBlur={() => commitManualDate(dateDraft)}
            className="mt-0.5 w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold tabular-nums text-zinc-900 outline-none placeholder:font-medium placeholder:text-zinc-300 focus:ring-0"
          />
        </div>
      </div>
      <div className="my-2 h-9 w-px shrink-0 bg-zinc-200" />
      <div className="flex min-w-[112px] flex-1 items-center gap-2 px-3 py-2">
        <Clock3 size={17} className="shrink-0 text-zinc-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <span className="block text-[9px] font-bold uppercase tracking-[.13em] text-zinc-400">Time</span>
          <input
            type="time"
            step="60"
            aria-label={`${label || 'Reservation'} time`}
            value={currentTime}
            min={minTime}
            max={maxTime}
            onChange={handleTimeChange}
            className="mt-0.5 w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold tabular-nums text-zinc-900 outline-none focus:ring-0 [color-scheme:light]"
          />
        </div>
      </div>
      <div className="relative mr-1.5 shrink-0">
        <button
          type="button"
          aria-label="Open date calendar"
          aria-expanded={calendarOpen}
          onClick={() => setCalendarOpen(open => !open)}
          className={`grid h-10 w-10 place-items-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${calendarOpen ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'}`}
        >
          <CalendarDays size={17} />
        </button>
      </div>
    </div>
    <p className={`mt-1.5 text-[10px] leading-4 ${invalid ? 'font-medium text-red-600' : 'text-zinc-400'}`}>
      {invalid ? 'Enter a valid date and time within the permitted booking window.' : hint}
    </p>

    {calendarOpen && <div role="dialog" aria-label={`${label || 'Reservation'} calendar`} className="absolute right-0 top-[calc(100%+8px)] z-[90] w-[min(320px,calc(100vw-40px))] rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_20px_60px_rgba(0,0,0,.18)]">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[.16em] text-zinc-400">Choose date</p>
          <p className="mt-0.5 text-base font-bold tracking-tight text-zinc-900">{format(calendarMonth, 'MMMM yyyy')}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(month => subMonths(month, 1))} className="grid h-8 w-8 place-items-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"><ChevronLeft size={16}/></button>
          <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(month => addMonths(month, 1))} className="grid h-8 w-8 place-items-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"><ChevronRight size={16}/></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day} className="pb-2 text-[9px] font-bold uppercase tracking-wide text-zinc-400">{day}</span>)}
        {days.map(day => {
          const selected = isSameDay(day, currentDate)
          const disabled = isDateDisabled(day)
          const outsideMonth = day.getMonth() !== calendarMonth.getMonth()
          return <button
            key={day.toISOString()}
            type="button"
            disabled={disabled}
            aria-label={format(day, 'EEEE, dd MMMM yyyy')}
            aria-pressed={selected}
            onClick={() => chooseDate(day)}
            className={`grid aspect-square place-items-center rounded-lg text-xs font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 ${selected ? 'bg-zinc-950 text-white shadow-sm' : disabled ? 'cursor-not-allowed text-zinc-200' : outsideMonth ? 'text-zinc-300 hover:bg-zinc-50' : 'text-zinc-700 hover:bg-zinc-100'}`}
          >{format(day, 'd')}</button>
        })}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3">
        <span className="text-[10px] text-zinc-400">Time stays editable in the field.</span>
        <button type="button" onClick={() => { setCalendarMonth(startOfMonth(currentDate)); chooseDate(currentDate) }} className="text-[10px] font-bold text-zinc-700 hover:text-zinc-950">Current selection</button>
      </div>
    </div>}
  </div>
}
