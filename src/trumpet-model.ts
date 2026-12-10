import {
  CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';

type Point = [number, number, number];

export function createTrumpetModel() {
  const model = new Group();
  const pistons: Group[] = [];
  const brass = new MeshStandardMaterial({ color: '#eaaa44', metalness: 0.88, roughness: 0.24 });
  const innerBrass = new MeshStandardMaterial({ color: '#a3551d', metalness: 0.77, roughness: 0.38 });
  const silver = new MeshStandardMaterial({ color: '#d8d6cf', metalness: 0.82, roughness: 0.25 });
  const pearl = new MeshStandardMaterial({ color: '#eee1bd', metalness: 0.23, roughness: 0.27 });

  function tube(points: Point[], radius: number) {
    const curve = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
    model.add(new Mesh(new TubeGeometry(curve, points.length * 8, radius, 16, false), brass));
  }

  function turned(profile: [number, number][], position: Point, material: MeshStandardMaterial, rotation: number) {
    const mesh = new Mesh(new LatheGeometry(profile.map(([x, radius]) => new Vector2(radius, x)), 72), material);
    mesh.rotation.z = rotation;
    mesh.position.set(...position);
    model.add(mesh);
  }

  // The bell has a rolled rim and a separate interior surface.
  const bell: [number, number][] = [
    [-2.13, .109], [-1.6, .114], [-.8, .119], [0, .135], [.77, .163], [1.32, .195],
    [1.72, .241], [2.02, .295], [2.27, .355], [2.47, .428], [2.65, .515],
    [2.81, .616], [2.93, .715], [3.01, .796], [3.07, .85], [3.13, .876], [3.16, .873],
  ];
  turned(bell, [0, .21, -.12], brass, -Math.PI / 2);
  turned(bell.map(([x, radius]): [number, number] => [x, radius - .027]).reverse(),
    [0, .21, -.12], innerBrass, -Math.PI / 2);
  const lip = new Mesh(new TorusGeometry(.859, .022, 12, 72), brass);
  lip.rotation.y = Math.PI / 2;
  lip.position.set(3.151, .21, -.12);
  model.add(lip);
  const throat = new Mesh(new CylinderGeometry(.086, .086, .02, 24), innerBrass);
  throat.rotation.z = Math.PI / 2;
  throat.position.set(-2.01, .21, -.12);
  model.add(throat);

  // Leadpipe, main tuning slide, and the return bend into the bell pipe.
  tube([[-2.81, .49, .33], [-1.7, .49, .33], [-.64, .49, .39], [.91, .49, .39], [1.63, .47, .39],
    [1.95, .36, .39], [2.09, .1, .39], [2.09, -.23, .39], [1.96, -.49, .39], [1.66, -.61, .39],
    [1.12, -.62, .39], [.21, -.57, .39]], .088);
  tube([[-.87, -.59, .41], [-1.44, -.68, .37], [-1.88, -.68, .1], [-2.18, -.56, -.1],
    [-2.34, -.32, -.12], [-2.36, -.06, -.12], [-2.26, .14, -.12], [-2.08, .21, -.12]], .109);
  turned([[-3.29, .146], [-3.24, .155], [-3.17, .134], [-3.12, .10], [-3.02, .067],
    [-2.87, .058], [-2.75, .064], [-2.72, .092]], [0, .49, .33], silver, -Math.PI / 2);
  const cup = new Mesh(new TorusGeometry(.126, .024, 12, 40), silver);
  cup.position.set(-3.28, .49, .33);
  cup.rotation.y = Math.PI / 2;
  model.add(cup);

  function cylinder(at: Point, radius: number, height: number, material: MeshStandardMaterial, parent = model) {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, height, 28), material);
    mesh.position.set(...at);
    parent.add(mesh);
  }

  // Three piston valves and their slide loops sit in front of the bell pipe.
  for (const [x, slideDepth] of [[-.94, .62], [-.37, .38], [.20, .78]] as const) {
    cylinder([x, -.15, .42], .177, 1.15, brass);
    cylinder([x, -.746, .42], .199, .085, brass);
    cylinder([x, .451, .42], .206, .11, brass);
    const piston = new Group();
    piston.position.set(x, .451, .42);
    cylinder([0, .151, 0], .062, .23, silver, piston);
    cylinder([0, .287, 0], .177, .072, brass, piston);
    cylinder([0, .33, 0], .149, .024, pearl, piston);
    model.add(piston);
    pistons.push(piston);

    tube([[x, -.04, .49], [x - .13, -.04, .66], [x - .17, -.14, .66 + slideDepth * .5],
      [x - .16, -.37, .66 + slideDepth], [x, -.51, .66 + slideDepth],
      [x + .13, -.58, .66 + slideDepth * .5], [x + .11, -.58, .64], [x, -.54, .48]], .062);
  }

  tube([[1.25, -.60, .39], [1.25, -.32, .24], [1.25, .13, -.12]], .041);
  tube([[-1.41, .49, .33], [-1.41, .46, .13], [-1.41, .22, -.12]], .04);
  const fingerRing = new Mesh(new TorusGeometry(.116, .025, 12, 32), brass);
  fingerRing.position.set(.9, -.42, .51);
  model.add(fingerRing);
  return { model, pistons };
}
