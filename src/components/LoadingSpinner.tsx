export default function LoadingSpinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'w-6 h-6', md: 'w-10 h-10', lg: 'w-16 h-16' }
  return (
    <div className="flex items-center justify-center min-h-[200px]">
      <div className={`${sizes[size]} border-3 border-cream-300 border-t-brand-red rounded-full animate-spin`}
        style={{ borderTopColor: '#C83B22', borderWidth: '3px' }}
      />
    </div>
  )
}
