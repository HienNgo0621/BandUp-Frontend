/** BandUp's supplied transparent logo. The adjacent wordmark provides its accessible name. */
export function BrandMark() {
  return <span className="logo-mark bu-brand-image" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}bandup-logo.webp`} alt="" width={1536} height={1024}/></span>;
}
