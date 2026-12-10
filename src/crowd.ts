import {
  CapsuleGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry,
} from 'three';

const shirt = new CapsuleGeometry(.22, .39, 5, 12);
const head = new SphereGeometry(.24, 16, 12);
const arm = new CapsuleGeometry(.075, .31, 4, 9);
const leg = new CapsuleGeometry(.087, .34, 4, 9);
const dot = new SphereGeometry(1, 10, 8);
const shadowGeometry = new CircleGeometry(1, 24);
const trousers = new MeshStandardMaterial({ color: '#22263e', roughness: .8 });
const shoe = new MeshStandardMaterial({ color: '#191925', roughness: .65 });
const eye = new MeshBasicMaterial({ color: '#342331' });

// X, depth, scale, T-shirt, skin, and hair. Two staggered rows leave room to jump.
const lineup = [
  [-4.92, -.59, .92, '#72bb89', '#b76f50', '#43252b'],
  [-3.69, -.94, 1.03, '#ef7a72', '#f4b184', '#733f39'],
  [-2.49, -.63, .93, '#a995ed', '#8f5643', '#3f2834'],
  [-1.46, -.86, .86, '#f3bb64', '#dc9665', '#4b2e31'],
  [-4.53, .78, 1.05, '#e3779c', '#f5bc95', '#794233'],
  [-3.30, .65, .99, '#73becc', '#9c6047', '#2b2736'],
  [-2.12, .87, 1.11, '#e9b955', '#d9996d', '#633c37'],
] as const;

export function createCrowd(floor: number) {
  const group = new Group();

  const dancers = lineup.map(([x, z, scale, color, complexion, hairColor], index) => {
    const dancer = new Group();
    dancer.scale.setScalar(scale);
    group.add(dancer);
    const top = new MeshStandardMaterial({ color, roughness: .74 });
    const skin = new MeshStandardMaterial({ color: complexion, roughness: .8 });
    const hair = new MeshStandardMaterial({ color: hairColor, roughness: .9 });

    const shadow = new Mesh(shadowGeometry, new MeshBasicMaterial({
      color: '#0e1423', transparent: true, opacity: .31, depthWrite: false,
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, floor + .018, z);
    shadow.scale.set(.36 * scale, .26 * scale, 1);
    group.add(shadow);

    const body = new Mesh(shirt, top);
    body.position.y = .84;
    body.scale.z = .78;
    dancer.add(body);

    const face = new Group();
    face.position.set(0, 1.40, .015);
    dancer.add(face);

    const skull = new Mesh(head, skin);
    face.add(skull);
    const hairstyle = new Mesh(dot, hair);
    hairstyle.scale.set(.246, .118, .238);
    hairstyle.position.set(0, .151, -.047);
    face.add(hairstyle);

    const nose = new Mesh(dot, skin);
    nose.scale.set(.056, .044, .052);
    nose.position.set(0, -.021, .24);
    face.add(nose);
    for (const sign of [-1, 1]) {
      const pupil = new Mesh(dot, eye);
      pupil.scale.set(.023, .033, .018);
      pupil.position.set(sign * .084, .033, .219);
      face.add(pupil);
    }

    const arms: Group[] = [];
    const legs: Group[] = [];
    for (const sign of [-1, 1]) {
      const shoulder = new Group();
      shoulder.position.set(sign * .205, 1.045, .007);
      dancer.add(shoulder);
      const sleeve = new Mesh(arm, top);
      sleeve.position.y = -.163;
      shoulder.add(sleeve);
      const hand = new Mesh(dot, skin);
      hand.position.y = -.407;
      hand.scale.set(.078, .094, .075);
      shoulder.add(hand);
      arms.push(shoulder);

      const hip = new Group();
      hip.position.set(sign * .105, .57, 0);
      dancer.add(hip);
      const pants = new Mesh(leg, trousers);
      pants.position.y = -.219;
      hip.add(pants);
      const foot = new Mesh(dot, shoe);
      foot.position.set(0, -.50, .064);
      foot.scale.set(.092, .066, .142);
      hip.add(foot);
      legs.push(hip);
    }

    return { x, z, index, dancer, face, arms, legs, shadow };
  });

  function pose(beat: number, energy: number) {
    const intensity = energy ** 1.32;
    for (const { x, z, index, dancer, face, arms, legs, shadow } of dancers) {
      const rhythm = beat * (1 + index * .035) + index * 1.81;
      const travel = beat * .53 + index * 2.71;
      const sway = Math.sin(rhythm);
      const hop = Math.max(0, Math.sin(rhythm * 1.12 + .7)) ** 1.38;
      const jump = hop * (energy * .12 + intensity * .9);
      dancer.position.set(x + Math.sin(travel) * intensity * .61,
        floor + jump, z + Math.cos(travel) * intensity * .39);
      dancer.rotation.set(Math.sin(rhythm) * intensity * .36,
        1.08 + Math.sin(travel) * intensity * 1.4,
        .045 + sway * (.10 * energy + .47 * intensity));
      face.rotation.x = -.105 - Math.sin(rhythm + .65) * (.22 * energy + .58 * intensity);
      face.rotation.y = Math.sin(travel + .9) * intensity * .42;
      arms.forEach((limb, side) => {
        const direction = side ? 1 : -1;
        const pump = Math.sin(rhythm + side * 2.5);
        limb.rotation.x = -.08 + pump * intensity * 1.42;
        limb.rotation.z = direction * (.13 + energy * .41 + intensity * (1.42 + pump * .74));
      });
      legs.forEach((limb, side) => {
        const direction = side ? 1 : -1;
        limb.rotation.x = Math.sin(rhythm + side * Math.PI) * intensity * .71;
        limb.rotation.z = direction * (.04 + hop * intensity * .41);
      });
      shadow.position.x = dancer.position.x;
      shadow.position.z = dancer.position.z;
      shadow.material.opacity = .31 - jump * .17;
    }
  }

  pose(0, 0);
  return { group, pose };
}
