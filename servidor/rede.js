import { networkInterfaces } from 'node:os';

const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|docker|wsl|hyper-v|loopback|tailscale|zerotier|^br-|^veth|^tun|^utun/i;

/** IPs do computador na rede local, os mais prováveis primeiro. */
export function enderecosLocais(interfaces = networkInterfaces()) {
  const nota = (r) => (VIRTUAL.test(r.nome) ? 10 : 0)
    + (r.ip.startsWith('192.168.') ? 0 : r.ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(r.ip) ? 2 : 5);
  return Object.entries(interfaces)
    .flatMap(([nome, lista]) => (lista || []).map((i) => ({ nome, ip: i.address, interno: i.internal, v4: i.family === 'IPv4' || i.family === 4 })))
    .filter((r) => r.v4 && !r.interno && !r.ip.startsWith('169.254.'))
    .sort((a, b) => nota(a) - nota(b))
    .map((r) => r.ip);
}
