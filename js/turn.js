// Kredensial TURN sementara dari fungsi "turn" di Supabase
async function loadTurn() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;
  const { data, error } = await db.functions.invoke('turn');
  if (error || !data?.iceServers) return console.warn('TURN belum aktif, panggilan memakai sambungan langsung.');
  // port 53 diblokir browser
  const iceServers = [data.iceServers].flat().map(s => ({ ...s, urls: [s.urls].flat().filter(u => !/:53(\?|$)/.test(u)) }));
  peer.options.config = { ...peer.options.config, iceServers };
}
loadTurn();
setInterval(loadTurn, 12 * 3600 * 1000);
