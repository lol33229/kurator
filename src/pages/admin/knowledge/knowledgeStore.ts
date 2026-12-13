import { isStaffSession } from '@/pages/account/currentUser'
import { getKnowledge, putKnowledge } from '@/shared/api/support'
import { createStore } from '../createStore'

// Материал базы знаний: бот узнаёт вопрос по формулировкам и отвечает текстом answer
export type KnowledgeItem = {
  id: string
  title: string
  questions: string[]
  answer: string
  updated: string
  // Кому бот показывает материал; по умолчанию всем
  audience?: 'all' | 'mentor' | 'mentee'
}

const ITEMS: KnowledgeItem[] = [
  {
    id: 'request',
    title: 'Как отправить заявку наставнику',
    questions: ['Как отправить заявку?', 'Как выбрать ментора?', 'Где кнопка «Отправить заявку»?'],
    answer:
      'Откройте раздел «Менторы», выберите наставника и нажмите «Отправить заявку» в его карточке. Наставник получит уведомление и ответит в течение 2 дней.',
    updated: '14.11.2026',
    audience: 'mentee',
  },
  {
    id: 'reschedule',
    title: 'Как перенести встречу',
    questions: ['Как перенести встречу?', 'Можно ли поменять время встречи?', 'Не успеваю на занятие, можно сдвинуть?'],
    answer: 'Откройте встречу в разделе «События» и нажмите «Перенести». Предупредите вторую сторону минимум за сутки.',
    updated: '10.11.2026',
  },
  {
    id: 'change-mentor',
    title: 'Как сменить наставника',
    questions: ['Хочу другого наставника', 'Как сменить ментора?'],
    answer: 'Напишите куратору через ИИ-бота или оставьте обращение в карточке пары. Куратор инициирует повторный подбор.',
    updated: '02.11.2026',
    audience: 'mentee',
  },
  {
    id: 'price',
    title: 'Стоимость наставничества',
    questions: ['Сколько стоит ментор?', 'Наставничество платное?'],
    answer: 'Стоимость указана в карточке каждого ментора. Есть наставники, которые занимаются бесплатно — их можно найти через фильтр.',
    updated: '28.10.2026',
  },
  {
    id: 'complaint',
    title: 'Как пожаловаться на пользователя',
    questions: ['Как подать жалобу?', 'Наставник ведёт себя некорректно'],
    answer: 'Откройте профиль пользователя и нажмите «Пожаловаться». Куратор рассмотрит жалобу в течение суток.',
    updated: '20.10.2026',
  },
  {
    id: 'find-mentor',
    title: 'Как найти ментора',
    questions: ['Как найти наставника?', 'Как подобрать ментора?', 'Где поиск менторов?'],
    answer:
      'Откройте раздел «Менторы»: ИИ уже подобрал наставников под вашу анкету. Уточните выдачу фильтрами, а подходящих кандидатов добавьте в сравнение.',
    updated: '15.10.2026',
    audience: 'mentee',
  },
  {
    id: 'meeting',
    title: 'Как назначить встречу',
    questions: ['Как назначить встречу?', 'Как созвониться?', 'Как добавить встречу в календарь?'],
    answer:
      'Откройте чат в «Сообщениях» и нажмите «Назначить встречу». Укажите тему, дату, время, длительность и формат — собеседник получит приглашение.',
    updated: '15.10.2026',
  },
  {
    id: 'compatibility',
    title: 'Как считается совместимость',
    questions: ['Как считается совместимость?', 'Что значит процент совместимости?', 'Как работает подбор?'],
    answer:
      'ИИ сравнивает анкеты по навыкам, целям, интересам, уровню и опыту, графику, формату встреч, продолжительности и направлению. Каждый критерий даёт свой вклад, а итог показывается в процентах.',
    updated: '12.10.2026',
  },
  {
    id: 'accept-request',
    title: 'Как принять заявку',
    questions: ['Как принять заявку?', 'Где новые запросы от менти?'],
    answer:
      'Откройте заявку на главной в блоке «Новые запросы». Посмотрите анкету и процент совместимости, затем нажмите «Принять заявку». После этого откроются чат и контакты менти.',
    updated: '10.10.2026',
    audience: 'mentor',
  },
  {
    id: 'rate-mentee',
    title: 'Как оценить менти',
    questions: ['Как оценить менти?', 'Как оставить отзыв о менти?'],
    answer:
      'После создания пары в профиле менти появляется кнопка «Оценить». Поставьте общую оценку и оцените вовлечённость, выполнение заданий и пунктуальность.',
    updated: '10.10.2026',
    audience: 'mentor',
  },
]

// Копия в браузере; общая база лежит в ML-сервисе
const store = createStore(ITEMS, 'kurator.knowledge.v1')

export const useKnowledge = store.use

// Берём сохранённую куратором базу; если сервис молчит — работаем с копией
getKnowledge()
  .then((items) => items && store.set(() => items.map((item) => ({ ...item, updated: item.updated ?? '' }))))
  .catch(() => undefined)

// Сервис не принял правку: она осталась только в этом браузере
export const OFFLINE = 'Сохранено только в этом браузере: ML-сервис недоступен'

// Правку куратора отправляем в сервис целиком; без входа куратора — только в браузере
function change(update: (list: KnowledgeItem[]) => KnowledgeItem[]): Promise<void> {
  store.set(update)
  if (!isStaffSession()) return Promise.resolve()
  return putKnowledge(store.get()).then(() => undefined)
}

const today = () => new Date().toLocaleDateString('ru-RU')

export const addKnowledge = (item: Omit<KnowledgeItem, 'id' | 'updated'>) =>
  change((list) => [{ ...item, id: crypto.randomUUID(), updated: today() }, ...list])

export const updateKnowledge = (id: string, patch: Omit<KnowledgeItem, 'id' | 'updated'>) =>
  change((list) => list.map((item) => (item.id === id ? { ...item, ...patch, updated: today() } : item)))

export const removeKnowledge = (id: string) => change((list) => list.filter((item) => item.id !== id))
