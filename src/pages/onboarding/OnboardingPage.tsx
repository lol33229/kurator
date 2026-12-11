import { useCallback, useId, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LandingPage } from '@/pages/landing/LandingPage'
import formStyles from '@/shared/ui/AuthForm/AuthForm.module.css'
import { Modal } from '@/shared/ui/Modal/Modal'
import { BasicInfoStep, type BasicInfo } from './BasicInfoStep'
import { GoalStep, type Goal } from './GoalStep'
import { MentorProfileStep, type MentorProfile } from './MentorProfileStep'
import { MentorTermsStep, type MentorTerms } from './MentorTermsStep'
import { PreferencesStep, type Preferences } from './PreferencesStep'
import { ProgressSteps } from './ProgressSteps'
import { RoleStep } from './RoleStep'
import { BackendUnavailable } from '@/shared/api/backend'
import { profileError, saveMenteeProfile, saveMentorProfile } from './saveProfile'
import { saveStudentProfile } from './savedProfile'
import styles from './Onboarding.module.css'

const TOTAL_STEPS = 4

const STEP_DIALOG_CLASS: Record<number, string | undefined> = {
  2: styles.dialogStep2,
  3: styles.dialogStep3,
  4: styles.dialogStep4,
}

const MENTOR_STEP_DIALOG_CLASS: Record<number, string | undefined> = {
  2: styles.dialogStep2,
  3: styles.dialogMentorStep3,
}

export function OnboardingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const titleId = useId()
  const [step, setStep] = useState(1)
  // Роль может прийти из регистрации («Стать наставником»)
  const [role, setRole] = useState<string>(location.state?.role ?? '')
  const [basicInfo, setBasicInfo] = useState<BasicInfo>({
    firstName: '',
    lastName: '',
    age: '',
    city: '',
    language: '',
    photo: null,
  })
  const [preferences, setPreferences] = useState<Preferences>({
    skills: [],
    level: '',
    tasks: [],
    format: '',
    availability: '',
    budgetFrom: '',
    budgetTo: '',
  })
  const [goal, setGoal] = useState<Goal>({ goal: '', deadline: '' })
  const [mentorProfile, setMentorProfile] = useState<MentorProfile>({
    position: '',
    experience: '',
    skills: [],
    levels: {},
    directions: [],
  })
  const [mentorTerms, setMentorTerms] = useState<MentorTerms>({
    format: '',
    availability: '',
    priceModel: '',
    price: '',
    freeTrial: false,
  })
  // Ошибка сохранения анкеты на бэкенде
  const [submitError, setSubmitError] = useState<string>()
  const isMentor = role === 'mentor'
  const dialogClass = isMentor ? MENTOR_STEP_DIALOG_CLASS[step] : STEP_DIALOG_CLASS[step]

  // Менти попадает на свой главный экран; экрана ментора пока нет, там заглушка
  const close = useCallback(() => navigate(role === 'mentor' ? '/mentor' : '/student'), [navigate, role])

  // Последний шаг: сохраняем анкету на бэкенде; без бэкенда — демо, просто идём дальше
  const finish = async (save: () => Promise<boolean>) => {
    setSubmitError(undefined)
    try {
      await save()
    } catch (error) {
      if (!(error instanceof BackendUnavailable)) return setSubmitError(profileError(error))
    }
    if (!isMentor) saveStudentProfile(basicInfo, preferences, goal)
    close()
  }

  return (
    <>
      <LandingPage />
      <Modal
        labelledBy={titleId}
        onClose={close}
        className={[styles.dialog, dialogClass].filter(Boolean).join(' ')}
      >
        <h2 id={titleId} className={`${formStyles.title} ${styles.title}`}>
          Заполнение анкеты
        </h2>
        <ProgressSteps current={step} total={TOTAL_STEPS} />
        {step === 1 && <RoleStep role={role} onChange={setRole} onNext={() => setStep(2)} />}
        {step === 2 && (
          <BasicInfoStep values={basicInfo} onChange={setBasicInfo} onBack={() => setStep(1)} onNext={() => setStep(3)} />
        )}
        {step === 3 && isMentor && (
          <MentorProfileStep
            values={mentorProfile}
            onChange={setMentorProfile}
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
          />
        )}
        {step === 3 && !isMentor && (
          <PreferencesStep
            values={preferences}
            onChange={setPreferences}
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
          />
        )}
        {/* Пока нет API: после последнего шага открываем главную */}
        {step === 4 && isMentor && (
          <MentorTermsStep
            values={mentorTerms}
            onChange={setMentorTerms}
            onBack={() => setStep(3)}
            onNext={() => void finish(() => saveMentorProfile(basicInfo, mentorProfile, mentorTerms))}
          />
        )}
        {step === 4 && !isMentor && (
          <GoalStep
            values={goal}
            onChange={setGoal}
            onBack={() => setStep(3)}
            onNext={() => void finish(() => saveMenteeProfile(basicInfo, preferences, goal))}
          />
        )}
        {submitError && (
          <p className={styles.submitError} role="alert">
            {submitError}
          </p>
        )}
      </Modal>
    </>
  )
}
