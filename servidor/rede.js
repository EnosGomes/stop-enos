import { networkInterfaces } from 'node:os';
import { ordenarEnderecos } from './enderecos.js';

/** IPs do computador na rede local. */
export const enderecosLocais = (interfaces = networkInterfaces()) => ordenarEnderecos(
  Object.entries(interfaces).flatMap(([nome, lista]) => (lista || [])
    .filter((i) => !i.internal && (i.family === 'IPv4' || i.family === 4))
    .map((i) => ({ nome, ip: i.address }))),
);
