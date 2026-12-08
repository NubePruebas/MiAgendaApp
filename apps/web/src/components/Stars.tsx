type StarsProps = {
  value: number;
  size?: number;
  className?: string;
};

/** Estrellas de 1 a 5, con relleno parcial redondeado al entero más cercano. */
export function Stars({ value, size = 16, className = "" }: StarsProps) {
  const rounded = Math.round(value);
  return (
    <span
      className={`inline-flex items-center gap-0.5 align-middle ${className}`}
      role="img"
      aria-label={`${value} de 5 estrellas`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <svg
          key={index}
          viewBox="0 0 20 20"
          width={size}
          height={size}
          className={index < rounded ? "text-amber-400" : "text-stone-200"}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
        </svg>
      ))}
    </span>
  );
}
