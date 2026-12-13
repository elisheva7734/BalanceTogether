import { useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Button, buttonClasses, Dialog, useToast } from '@/components/ui'
import { groupLink } from '@/lib/savedGroups'
import { AccessNotice } from './AccessNotice'

interface Props {
  open: boolean
  onClose: () => void
  token: string
  groupName: string
  justCreated?: boolean
}

export function ShareLinkDialog({ open, onClose, token, groupName, justCreated }: Props) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const link = groupLink(token)
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`הצטרפו לקבוצה "${groupName}" בביחד באיזון:\n${link}`)}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast('הקישור הועתק')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast('לא הצלחנו להעתיק. סמנו את הקישור והעתיקו ידנית.', 'error')
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={justCreated ? 'הקבוצה נוצרה!' : 'שיתוף הקבוצה'}
      footer={
        <Button variant="secondary" onClick={onClose}>
          סגירה
        </Button>
      }
    >
      <p className="mb-3 text-ink-muted">שלחו את הקישור לחברי הקבוצה כדי שיוכלו להצטרף.</p>
      <input
        readOnly
        dir="ltr"
        value={link}
        aria-label="קישור לקבוצה"
        onFocus={(e) => e.currentTarget.select()}
        className="mb-3 h-11 w-full rounded-xl border border-line bg-canvas px-3 font-mono text-sm"
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={copy} icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}>
          {copied ? 'הועתק' : 'העתקת קישור'}
        </Button>
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary')}>
          <MessageCircle className="size-4" aria-hidden="true" />
          שיתוף בוואטסאפ
        </a>
      </div>
      <AccessNotice />
    </Dialog>
  )
}
