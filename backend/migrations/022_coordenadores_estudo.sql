CREATE TABLE estudos_coordenadores (
  id_estudo UUID NOT NULL REFERENCES estudos(id_estudo) ON DELETE CASCADE,
  id_coordenador UUID NOT NULL REFERENCES usuarios(id_usuario),
  PRIMARY KEY (id_estudo, id_coordenador)
);
