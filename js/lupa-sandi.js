// Lupa kata sandi: kode dikirim ke email, lalu buat kata sandi baru
const forgot = btn('Lupa kata sandi?', () => {
  const mail = Object.assign(el('input'), { type: 'email', placeholder: 'Email akun', value: $('email').value.trim() });
  modal(el('b', '', 'Lupa kata sandi'), mail, btn('Kirim kode', async () => {
    const email = mail.value.trim();
    if (!email) return toast('Isi email dulu.');
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' });
    if (error) return toast(error.message);
    newPassword(email);
  }, 'go'));
});
function newPassword(email) {
  let verified = false;
  const code = Object.assign(el('input'), { placeholder: 'Kode dari email', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 10 });
  const pass = Object.assign(el('input'), { type: 'password', placeholder: 'Kata sandi baru (min. 6)', autocomplete: 'new-password' });
  modal(el('b', '', 'Kata sandi baru'), el('p', '', 'Kalau email terdaftar, kodenya dikirim. Cek juga folder spam.'), code, pass, btn('Simpan', async () => {
    if (pass.value.length < 6) return toast('Kata sandi minimal 6 karakter.');
    if (!verified) {
      const { error } = await db.auth.verifyOtp({ email, token: code.value.trim(), type: 'recovery' });
      if (error) return toast('Kode salah atau kedaluwarsa.');
      verified = true;
    }
    const { error } = await db.auth.updateUser({ password: pass.value });
    if (error) return toast(error.message);
    toast('Kata sandi diganti.', false);
    setTimeout(() => location.reload(), 1500);
  }, 'go'));
}
$('signup').after(forgot);
