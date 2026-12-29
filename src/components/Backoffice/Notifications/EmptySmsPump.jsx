// The balance and its consequences are live text, outside the illustration.
export default function EmptySmsPump() {
  return (
    <svg className="bo-empty-pump" viewBox="0 0 220 160" fill="none" aria-hidden="true" focusable="false">
      <ellipse cx="112" cy="148" rx="74" ry="7" fill="#18062e" opacity=".6" />
      <g strokeLinecap="round" strokeLinejoin="round">
        {/* Hose and nozzle */}
        <path d="M149 89c31 0 2 47 28 47 25 0 7-44 7-70" stroke="#1b0934" strokeWidth="14" />
        <path d="M149 88c31 0 2 47 28 47 25 0 7-44 7-70" stroke="#ad89de" strokeWidth="7" />
        <path d="M184 55V40l-17-16" stroke="#d7bbff" strokeWidth="7" />
        <path d="M178 40h8l6 9v20h-13l-8-15z" fill="#ff655e" stroke="#240d3a" strokeWidth="4" />
        <path d="M177 52h5v9" stroke="#411d53" strokeWidth="4" />
        {/* Golden case */}
        <rect x="55" y="12" width="103" height="131" rx="21" fill="#f5891e" stroke="#240d3a" strokeWidth="4" />
        <rect x="57" y="14" width="93" height="122" rx="18" fill="#ffbf29" />
        <path d="M64 37q0-16 14-16h43" stroke="#ffe888" strokeWidth="5" />
        <rect x="46" y="134" width="120" height="15" rx="6" fill="#ff9227" stroke="#240d3a" strokeWidth="4" />
        <path d="M53 139h100" stroke="#ffd156" strokeWidth="4" />
        {/* Fuel gauge */}
        <rect x="68" y="29" width="72" height="41" rx="10" fill="#301348" stroke="#e4831a" strokeWidth="3" />
        <path d="M79 58a26 26 0 0 1 50 0" stroke="#846499" strokeWidth="6" />
        <path d="M79 58a26 26 0 0 1 6-11" stroke="#ff525c" strokeWidth="6" />
        <path d="M104 60 83 56" stroke="white" strokeWidth="4" />
        <circle cx="104" cy="60" r="5" fill="#fff3cd" />
        {/* Worried face */}
        <path d="M73 87q10-2 16-9m30 0q6 7 16 9" stroke="#391533" strokeWidth="5" />
        <g fill="#301138">
          <ellipse cx="84" cy="98" rx="6.5" ry="9" />
          <ellipse cx="124" cy="98" rx="6.5" ry="9" />
        </g>
        <circle cx="82" cy="95" r="2.3" fill="white" />
        <circle cx="122" cy="95" r="2.3" fill="white" />
        <path d="M94 120q10-14 20 0" stroke="#391533" strokeWidth="5" />
        <path d="M70 109h7m54 0h7" stroke="#ff7861" strokeWidth="6" />
        <path d="M56 69c-2 6-13 15-13 24a13 13 0 0 0 26 0c0-9-10-18-13-24Z" fill="#61d6ff" stroke="#240d3a" strokeWidth="3.5" />
        <path d="M50 95q0 4 4 5" stroke="white" strokeWidth="3" />
        <path d="m27 28 10 12m-20 8 15 3m-10 15 10-4" stroke="#ff807a" strokeWidth="5" />
      </g>
    </svg>
  );
}
