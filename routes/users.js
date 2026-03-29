export const getMe = (req, res) => {
  const u = req.user;
  res.json({ id: u.id, username: u.username, email: u.email, walletBalance: u.walletBalance, bets: u.bets });
};