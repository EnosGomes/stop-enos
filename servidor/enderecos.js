const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|docker|wsl|hyper-v|loopback|tailscale|zerotier|^br-|^veth|^tun|^utun|^p2p|^rmnet|^dummy/i;
const nota = (r) => (VIRTUAL.test(r.nome) ? 10 : 0)
  + (r.ip.startsWith('192.168.') ? 0 : r.ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(r.ip) ? 2 : 5);
/** Recebe [{ nome, ip }] e devolve os IPs, os mais prováveis primeiro. */
export const ordenarEnderecos = (lista) => lista
  .filter((r) => !r.ip.startsWith('169.254.') && !r.ip.startsWith('127.'))
  .sort((a, b) => nota(a) - nota(b))
  .map((r) => r.ip);
