type PagePlaceholderProps = {
  title: string
  note?: string
}

// Временная заглушка экрана
export function PagePlaceholder({ title, note = 'Экран в разработке.' }: PagePlaceholderProps) {
  return (
    <main style={{ padding: 24 }}>
      <h1>{title}</h1>
      {note && <p>{note}</p>}
    </main>
  )
}
