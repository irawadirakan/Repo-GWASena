import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, Mail, ArrowRight, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore.js';
import ErrorMessageArea from '../components/common/ErrorMessageArea.jsx';
import { formatUserFriendlyError } from '../services/apiClient.js';

/**
 * RegisterPage (Pendaftaran Akun Peneliti - Figma Aligned)
 * Acuan: 02 — Register.png, 02 — Register (Light).png
 * Kontrak Skema: RegisterIn (username: 3-50, email: max 120, password: min 8)
 */
export default function RegisterPage() {
  const navigate = useNavigate();
  const { register, loginDemo, loginGoogle, isLoading } = useAuthStore();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showMultiErrorWarning, setShowMultiErrorWarning] = useState(false);

  const handleGoogleCredentialResponse = async (response) => {
    if (!response?.credential) return;
    try {
      setError(null);
      await loginGoogle(response.credential);
      if (typeof window !== 'undefined') {
        localStorage.setItem('gwasena_has_logged_in', 'true');
        localStorage.removeItem('gwasena_is_demo');
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(formatUserFriendlyError(err) || err);
    }
  };

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '716278421982-m52k4f9lojkmpr22hg861skfj6pqktkd.apps.googleusercontent.com';

    const initializeGoogle = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleGoogleCredentialResponse,
        });

        const btnEl = document.getElementById('google-auth-button');
        if (btnEl) {
          btnEl.innerHTML = '';
          window.google.accounts.id.renderButton(btnEl, {
            theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
            size: 'large',
            shape: 'pill',
            width: 320,
            text: 'continue_with',
          });
        }
      }
    };

    if (window.google?.accounts?.id) {
      initializeGoogle();
    } else {
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(timer);
          initializeGoogle();
        }
      }, 100);
      return () => clearInterval(timer);
    }
  }, [navigate, loginGoogle]);

  // Validasi Real-time (Evaluasi Tester Poin 1 & 2)
  const cleanUsername = username.trim();
  const hasAlphanumeric = /[A-Za-z0-9]/.test(cleanUsername);
  const usernameRegex = /^[A-Za-z0-9_.-]{3,50}$/;
  const isUsernameValid = cleanUsername.length === 0 || (usernameRegex.test(cleanUsername) && hasAlphanumeric);

  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const dummyEmailPatterns = [
    'test@test.com', 'blablabla@gmail.com', '123@gmail.com', 'asdf@gmail.com',
    'abc@xyz.com', 'admin@admin.com', 'user@user.com', 'fake@gmail.com'
  ];
  const isDummyEmail = dummyEmailPatterns.includes(cleanEmail) || /^(test|blabla|1234?5?|asdf|qwerty|dummy|fake)@/i.test(cleanEmail);
  const isEmailFormatValid = emailRegex.test(cleanEmail);
  const isEmailAcceptable = cleanEmail.length === 0 || (isEmailFormatValid && !isDummyEmail);

  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const isPasswordValid = password.length === 0 || (password.length >= 8 && hasLetter && hasNumber);
  const isPasswordMatch = confirmPassword.length === 0 || (password === confirmPassword);

  // Pesan error per kolom (gabungan error submit + umpan balik real-time)
  const usernameError =
    errors.username ||
    (cleanUsername.length > 0 && !isUsernameValid ? '✗ 3–50 karakter & wajib huruf/angka' : '');
  const emailError =
    errors.email ||
    (cleanEmail.length > 0 && !isEmailAcceptable
      ? isDummyEmail
        ? '✗ Email dummy/percobaan tidak diizinkan'
        : '✗ Format email tidak valid'
      : '');
  const passwordError =
    errors.password ||
    (password.length > 0 && !isPasswordValid ? '✗ Min. 8 karakter (kombinasi huruf & angka)' : '');
  const confirmPasswordError =
    errors.confirmPassword ||
    (confirmPassword.length > 0 && !isPasswordMatch ? '✗ Konfirmasi kata sandi tidak cocok' : '');

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev, [field]: '' };
      if (Object.values(next).filter(Boolean).length <= 1) {
        setShowMultiErrorWarning(false);
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const usernameHasAlphanumeric = /[A-Za-z0-9]/.test(trimmedUsername);
    const emailIsDummy =
      dummyEmailPatterns.includes(trimmedEmail) ||
      /^(test|blabla|1234?5?|asdf|qwerty|dummy|fake)@/i.test(trimmedEmail);
    const passwordHasLetter = /[A-Za-z]/.test(password);
    const passwordHasNumber = /\d/.test(password);

    // Validasi Komprehensif Sekaligus (Simultaneous Multi-Field Validation)
    const nextErrors = {
      username:
        !usernameRegex.test(trimmedUsername) || !usernameHasAlphanumeric
          ? '✗ 3–50 karakter & wajib huruf/angka'
          : '',
      email: !emailRegex.test(trimmedEmail)
        ? '✗ Format email tidak valid'
        : emailIsDummy
        ? '✗ Email dummy/percobaan tidak diizinkan'
        : '',
      password:
        password.length < 8 || !passwordHasLetter || !passwordHasNumber
          ? '✗ Min. 8 karakter (kombinasi huruf & angka)'
          : '',
      confirmPassword:
        !confirmPassword || password !== confirmPassword
          ? '✗ Konfirmasi kata sandi tidak cocok'
          : '',
    };

    const errorCount = Object.values(nextErrors).filter(Boolean).length;
    if (errorCount > 0) {
      setErrors(nextErrors);
      setShowMultiErrorWarning(errorCount > 1);
      return;
    }

    setErrors({ username: '', email: '', password: '', confirmPassword: '' });
    setShowMultiErrorWarning(false);

    try {
      await register(trimmedUsername, email.trim(), password);

      // Tandai intro selesai dan arahkan ke login dengan membawa banner sukses
      localStorage.setItem('gwasena_intro_completed', 'true');
      navigate('/login', {
        state: { registered: true, username: trimmedUsername },
        replace: true,
      });
    } catch (err) {
      setError(formatUserFriendlyError(err) || err);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    try {
      await loginDemo();
      if (typeof window !== 'undefined') {
        localStorage.setItem('gwasena_has_logged_in', 'true');
        localStorage.setItem('gwasena_is_demo', 'true');
      }
      navigate('/dashboard', { replace: true });
    } catch (e) {
      setError(formatUserFriendlyError(e) || e);
    }
  };

  return (
    <div className="w-full max-w-md animate-fade-in py-2">
      <div className="figma-card p-7 sm:p-9">
        {/* Header Form */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-sans">
            Buat Akun Baru
          </h1>
          <p className="mt-1.5 font-serif text-sm text-slate-600 dark:text-slate-300">
            Daftarkan akun Anda untuk mulai melakukan analisis genomik terpadu di GWASena.
          </p>
        </div>

        {/* Kotak Galat Pesan Figma Message Banner */}
        <ErrorMessageArea error={error} onDismiss={() => setError(null)} className="mb-4" />

        {/* Form Registrasi */}
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {/* Kolom Username (Real-time & Simultaneous Validation) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="username"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
              >
                Username
              </label>
              {cleanUsername.length > 0 && !usernameError && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ Username valid
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <User className="h-4 w-4" />
              </span>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                maxLength={50}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearFieldError('username');
                }}
                placeholder="peneliti_ipb"
                aria-invalid={Boolean(usernameError)}
                className={`w-full rounded-xl border ${usernameError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-300 dark:border-white/10'} bg-[#F1F4FD] dark:bg-[#0F172E] py-2 pl-10 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#5B4DFE] focus:outline-none focus:ring-1 focus:ring-[#5B4DFE] transition-all font-medium`}
              />
            </div>
            {usernameError && (
              <p className="text-rose-500 text-xs mt-1 font-semibold">{usernameError}</p>
            )}
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300 font-medium">
              3–50 karakter (wajib mengandung huruf atau angka)
            </span>
          </div>

          {/* Kolom Email (Real-time & Simultaneous Validation) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
              >
                Alamat Email
              </label>
              {cleanEmail.length > 0 && !emailError && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ Format email valid
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <Mail className="h-4 w-4" />
              </span>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck="false"
                maxLength={120}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="peneliti@apps.ipb.ac.id"
                aria-invalid={Boolean(emailError)}
                className={`w-full rounded-xl border ${emailError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-300 dark:border-white/10'} bg-[#F1F4FD] dark:bg-[#0F172E] py-2 pl-10 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#5B4DFE] focus:outline-none focus:ring-1 focus:ring-[#5B4DFE] transition-all font-medium`}
              />
            </div>
            {emailError && (
              <p className="text-rose-500 text-xs mt-1 font-semibold">{emailError}</p>
            )}
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300 font-medium">
              Gunakan email institusi / pribadi yang sah (1 akun per email)
            </span>
          </div>

          {/* Kolom Password (Kekuatan Sandi: Min 8 Karakter & Kombinasi Huruf + Angka) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
              >
                Kata Sandi
              </label>
              {password.length > 0 && !passwordError && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ Sandi kuat
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <Lock className="h-4 w-4" />
              </span>
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                  clearFieldError('confirmPassword');
                }}
                placeholder="Minimal 8 karakter kombinasi huruf & angka"
                aria-invalid={Boolean(passwordError)}
                className={`w-full rounded-xl border ${passwordError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-300 dark:border-white/10'} bg-[#F1F4FD] dark:bg-[#0F172E] py-2 pl-10 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#5B4DFE] focus:outline-none focus:ring-1 focus:ring-[#5B4DFE] transition-all font-medium`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordError && (
              <p className="text-rose-500 text-xs mt-1 font-semibold">{passwordError}</p>
            )}
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300 font-medium">
              Minimal 8 karakter kombinasi huruf & angka (simbol seperti @, +, _ diperbolehkan)
            </span>
          </div>

          {/* Kolom Konfirmasi Password (Dengan Ikon Mata Independen & Real-time Matching) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
              >
                Konfirmasi Kata Sandi
              </label>
              {confirmPassword.length > 0 && !confirmPasswordError && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ Sandi cocok
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <Lock className="h-4 w-4" />
              </span>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError('confirmPassword');
                }}
                placeholder="Ulangi kata sandi"
                aria-invalid={Boolean(confirmPasswordError)}
                className={`w-full rounded-xl border ${confirmPasswordError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-300 dark:border-white/10'} bg-[#F1F4FD] dark:bg-[#0F172E] py-2 pl-10 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#5B4DFE] focus:outline-none focus:ring-1 focus:ring-[#5B4DFE] transition-all font-medium`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPasswordError && (
              <p className="text-rose-500 text-xs mt-1 font-semibold">{confirmPasswordError}</p>
            )}
          </div>

          {/* Pesan Ringkasan Error Multi-Kolom */}
          {showMultiErrorWarning && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
            >
              Mohon perbaiki kolom yang ditandai merah sebelum melanjutkan pendaftaran.
            </div>
          )}

          {/* Tombol Submit Registrasi (Figma Primary CTA #5B4DFE) */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 figma-btn-primary py-3 text-sm sm:text-base cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Mendaftarkan akun...</span>
              </>
            ) : (
              <>
                <span>Daftar Akun Sekarang</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          {/* Catatan Jaminan Privasi Data */}
          <p className="mt-2.5 text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 font-medium">
            🔒 Privasi Terjamin: Data akun dienkripsi secara aman dan hanya digunakan untuk mengelola sesi riset pribadi Anda.
          </p>

          {/* Opsi Google Sign-Up Resmi */}
          <div className="my-4">
            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-700"></div>
              <span className="flex-shrink mx-4 text-xs font-medium text-slate-400">atau</span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-700"></div>
            </div>
            <div id="google-auth-button" className="flex justify-center min-h-[44px]"></div>
          </div>

          {/* Opsi Akses Demo Instan */}
          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-white/10"></div>
            <span className="flex-shrink mx-2 text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
              atau mode pengujian
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-white/10"></div>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleDemoLogin}
            className="w-full py-3 px-6 rounded-full border border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 text-sm font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-all text-center shadow-sm"
          >
            Gunakan Akun Peneliti Demo di Layar Masuk
          </button>
        </form>

        {/* Footer Kartu Form */}
        <div className="mt-5 border-t border-slate-200 dark:border-white/10 pt-3.5 text-center">
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
            Sudah memiliki akun?{' '}
            <Link
              to="/login"
              className="font-bold text-[#0284C7] dark:text-[#06B6D4] hover:underline transition-colors"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
