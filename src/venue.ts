import {
  CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry,
} from 'three';

export const floorHeight = -1.42;
export const trumpetCenter = 2.78;

export function createVenue() {
  const venue = new Group();
  const floor = new Mesh(new CircleGeometry(13, 64), new MeshBasicMaterial({ color: '#172d2c' }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorHeight, 5);
  venue.add(floor);

  const edge = new MeshStandardMaterial({ color: '#854052', roughness: .71 });
  const deck = new MeshStandardMaterial({ color: '#563041', roughness: .82 });
  const riser = new Mesh(new CylinderGeometry(2.96, 3.03, .31, 60), edge);
  riser.position.set(trumpetCenter, floorHeight + .15, -.17);
  riser.scale.z = .67;
  venue.add(riser);

  const top = new Mesh(new CircleGeometry(2.95, 60), deck);
  top.rotation.x = -Math.PI / 2;
  top.scale.y = .67;
  top.position.set(trumpetCenter, floorHeight + .308, -.17);
  venue.add(top);

  const gold = new MeshBasicMaterial({ color: '#ffd795' });
  const lampShape = new SphereGeometry(.048, 8, 6);
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * (.13 + i * .082);
    const lamp = new Mesh(lampShape, gold);
    lamp.position.set(trumpetCenter + 2.98 * Math.cos(angle),
      floorHeight + .18, -.17 + 2.01 * Math.sin(angle));
    venue.add(lamp);
  }

  const trumpetShadow = new Mesh(new CircleGeometry(1, 32),
    new MeshBasicMaterial({ color: '#2c1e30', transparent: true, opacity: .5, depthWrite: false }));
  trumpetShadow.rotation.x = -Math.PI / 2;
  trumpetShadow.scale.set(2.05, .34, 1);
  trumpetShadow.position.set(trumpetCenter, floorHeight + .323, .1);
  venue.add(trumpetShadow);

  return venue;
}
