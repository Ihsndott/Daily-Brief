"use client";


import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { sessionDeadline, sessionKeys, SESSION_EXPIRED_MESSAGE } from "@/lib/session-policy";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faEnvelope,
  faLock,
  faEye,
  faEyeSlash,
  faArrowRight,
  faNewspaper,
  faShieldHalved,
} from "@fortawesome/free-solid-svg-icons";

function JournalistLogin({ expired }) {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [expiredInTab, setExpiredInTab] = useState(false);
  const [showExpiry, setShowExpiry] = useState(true);

  useEffect(() => {
    // An expired browser cookie can be removed before the server sees a reload.
    const timer = setTimeout(() => {
      for (const key of Object.values(sessionKeys)) {
        const deadline = sessionDeadline(sessionStorage.getItem(key));
        if (deadline && deadline <= Date.now()) {
          sessionStorage.removeItem(key);
          setExpiredInTab(true);
        }
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setShowExpiry(false);
    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        "/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email, password }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed.");
      }

      if (!data.token || !data.user?.role) {
        throw new Error("Invalid response from the server.");
      }

      if (data.user.role === "Admin") {
        sessionStorage.removeItem("journalistToken");
        sessionStorage.setItem("adminToken", data.token);
        router.replace("/admin/dashboard");
      } else if (data.user.role === "Journalist") {
        sessionStorage.removeItem("adminToken");
        sessionStorage.setItem("journalistToken", data.token);
        router.replace("/journalist/dashboard");
      } else {
        throw new Error("Your account does not have a supported role.");
      }
    } catch (err) {
      setError(
        err.message ||
        "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex flex-col bg-[#F4F8FC] md:mt-4 md:min-h-screen">
      {/* Top Navigation */}
      <header >
        <div className="max-w-7xl mx-auto px-4 py-2 md:px-8 md:py-4 flex items-center justify-end">

          <Link
            href="/"
            className="rounded text-xs font-semibold text-[#304867] transition hover:text-[#E7192D] focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-sm"
          >
            <span className="hidden sm:inline">Back to </span>
            News Portal
            <FontAwesomeIcon icon={faArrowRight} className="ml-2" />
          </Link>
        </div>
      </header>

      {/* Login Content */}
      <section className="flex-1 flex items-center justify-center px-4 pb-6 pt-1 md:py-14">
        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 bg-white rounded-xl overflow-hidden shadow-lg border border-[#E0E8F2]">
          {/* Login form */}
          <div className="p-4 sm:p-7 md:p-12 md:col-start-2 md:row-start-1 flex flex-col justify-center">
            <div className="mb-3 md:mb-8">
              <p className="text-[#E7192D] text-xs font-bold tracking-widest uppercase mb-1.5 md:mb-3">
                Welcome Back
              </p>

              <h2
                className="text-2xl font-bold text-[#071B3B] md:text-3xl"
                style={{ fontFamily: "'Georgia', serif" }}
              >
                Journalist Login
              </h2>

              <p className="text-sm text-[#536782] mt-1.5 leading-5 md:mt-3 md:leading-6">
                Enter your account details to access your journalist workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 md:space-y-5">
              {showExpiry && (expired || expiredInTab) && (
                <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {SESSION_EXPIRED_MESSAGE}
                </p>
              )}
              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-semibold text-[#071B3B] mb-2"
                >
                  Email Address
                </label>

                <div className="relative">
                  <FontAwesomeIcon
                    icon={faEnvelope}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#536782]"
                  />

                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    className="w-full h-12 pl-11 pr-4 text-sm text-[#071B3B] bg-[#F8FAFD] border border-[#DCE6F1] rounded-md outline-none focus:border-[#071B3B] focus:ring-2 focus:ring-[#536782] transition"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="password"
                    className="block text-sm font-semibold text-[#071B3B]"
                  >
                    Password
                  </label>
                </div>

                <div className="relative">
                  <FontAwesomeIcon
                    icon={faLock}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#536782]"
                  />

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="w-full h-12 pl-11 pr-12 text-sm text-[#071B3B] bg-[#F8FAFD] border border-[#DCE6F1] rounded-md outline-none focus:border-[#071B3B] focus:ring-2 focus:ring-[#536782] transition"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-0 top-0 grid size-12 place-items-center rounded-md text-[#536782] hover:text-[#071B3B] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#536782]"
                  >
                    <FontAwesomeIcon
                      icon={showPassword ? faEyeSlash : faEye}
                    />
                  </button>
                </div>
              </div>
             
             {/* display backend messages such as invalid credentials or an unapproved journalist account. */}
                  {error && (
                      <p
                        role="alert"
                        className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                      >
                        {error}
                      </p>
                    )}

              {/* Remember Me */}
              <div className="flex items-center">
                <label className="flex items-center gap-2 text-xs text-[#456080] cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#071B3B] w-4 h-4"
                  />
                  Remember me
                </label>
              </div>

              {/* Login Button */}
              <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 flex items-center justify-center gap-3 bg-[#071B3B] hover:bg-[#E7192D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B] text-white text-sm font-semibold rounded-md transition-colors duration-300 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? "Signing In..." : "Sign In"}
                    {!loading && <FontAwesomeIcon icon={faArrowRight} />}
                  </button>
            </form>

            {/* Account Notice */}
            <div className="mt-7 p-4 bg-[#F4F8FC] border border-[#E0E8F2] rounded-md">
              <p className="text-xs text-[#456080] leading-5">
                <FontAwesomeIcon
                  icon={faShieldHalved}
                  className="text-[#E7192D] mr-2"
                />
                 Sign in to access your authorised workspace, manage news content,
                 and contribute to the Daily Brief newsroom.
              </p>
            </div>

            <div className="mt-7 text-center">
              <Link
                href="/"
                className="text-xs font-semibold text-[#536782] hover:text-[#E7192D] transition"
              >
                <span className="mr-1">←</span> Return to Daily Brief
              </Link>
            </div>
          </div>

          {/* Branding panel */}
          <div className="relative bg-[#071B3B] text-white p-5 sm:p-7 md:p-12 md:col-start-1 md:row-start-1 flex flex-col justify-between md:min-h-[580px] overflow-hidden">
            {/* Decorative Circles */}
            <div className="absolute -top-20 -right-20 w-64 h-64 border border-white/10 rounded-full" />
            <div className="absolute -top-10 -right-10 w-44 h-44 border border-white/10 rounded-full" />
            <div className="absolute -bottom-28 -left-20 w-72 h-72 border border-white/10 rounded-full" />

            <div className="relative z-10">
              <span className="inline-block bg-[#E7192D] text-[10px] sm:text-xs tracking-widest font-bold px-3 py-2 rounded-sm uppercase">
                Journalist Portal
              </span>

              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] font-bold leading-tight mt-4 md:mt-7"
                style={{ fontFamily: "'Georgia', serif" }}
              >
                Your stories.
                <br />
                Your voice.
                <br />
                <span className="text-[#E7192D]">Our world.</span>
              </h2>

              <p className="text-sm text-gray-300 leading-7 mt-3 max-w-sm md:mt-5">
                Sign in to create compelling stories, submit articles for
                editorial review and bring important news to our readers.
              </p>
            </div>

            <div className="relative z-10 mt-5 border-t border-white/15 pt-4 md:mt-10 md:pt-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 shrink-0 rounded bg-white/10 flex items-center justify-center">
                  <FontAwesomeIcon
                    icon={faShieldHalved}
                    className="text-[#E7192D] text-lg"
                  />
                </div>

                <div>
                  <h3 className="text-sm font-semibold">
                    A trusted newsroom
                  </h3>
                  <p className="text-xs text-gray-400 leading-5 mt-1">
                    Secure access for authorised Daily Brief newsroom staff.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

     
    </main>
  );
}

export default JournalistLogin;
