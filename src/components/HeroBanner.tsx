import Link from "next/link";
import type { Banner } from "@/db/schema";

export default function HeroBanner({ banner }: { banner: Banner }) {
  return (
    <section className="container-x pt-4 md:pt-8">
      <div className="relative overflow-hidden rounded-3xl bg-beige">
        <picture>
          <source media="(min-width: 768px)" srcSet={banner.imageDesktop} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={banner.imageMobile} alt="" className="h-[440px] w-full object-cover md:h-[480px]" />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-b from-milk/90 via-milk/50 to-transparent md:bg-gradient-to-r md:from-milk/90 md:via-milk/55 md:to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-start p-6 pt-10 md:justify-center md:p-14">
          <h1 className="max-w-xl text-[2rem] leading-tight text-ink md:text-5xl">{banner.title}</h1>
          {banner.subtitle && <p className="mt-4 max-w-md text-base text-ink/80 md:text-lg">{banner.subtitle}</p>}
          <div className="mt-6">
            <Link href={banner.linkUrl} className="btn btn-primary">
              {banner.buttonText}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
