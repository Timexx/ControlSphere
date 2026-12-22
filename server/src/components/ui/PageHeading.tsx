export default function PageHeading({ title, detail }: { title: string; detail?: string }) {
  return (
    <h1
      aria-live="polite"
      className="mb-[18px] mt-[22px] max-w-[19em] text-statement-sm text-ink [text-wrap:balance] min-[600px]:mb-5 min-[600px]:mt-[26px] min-[600px]:text-[36px] min-[600px]:leading-[1.07] wide:mb-[22px] wide:mt-8 wide:text-statement wide:leading-[1.07]"
    >
      {title}
      {detail && <span className="block text-mut">{detail}</span>}
    </h1>
  )
}
