import json
import sys
import time
import xml.etree.ElementTree as ET
from xml.dom import minidom

KML_NS = 'http://www.opengis.net/kml/2.2'
WPML_NS = 'http://www.dji.com/wpmz/1.0.3'

ET.register_namespace('', KML_NS)
ET.register_namespace('wpml', WPML_NS)


def qname(namespace, tag):
    return f'{{{namespace}}}{tag}'


def add_text(parent, namespace, tag, value):
    element = ET.SubElement(parent, qname(namespace, tag))
    element.text = str(value)
    return element


def pretty_xml(element):
    rough = ET.tostring(element, encoding='utf-8', xml_declaration=True)
    return minidom.parseString(rough).toprettyxml(indent='  ', encoding='utf-8')


def clamp_speed(value):
    speed = float(value) if value is not None else 7.0
    return max(1.0, min(20.0, speed))


def normalize_gimbal_pitch(value):
    angle = float(value) if value is not None else -45.0
    if angle > 30:
        angle = -abs(angle)
    return max(-90.0, min(30.0, angle))


def compute_global_height(waypoints):
    if not waypoints:
        return 30.0
    total = sum(
        float(
            waypoint.get('relativeHeight', waypoint.get('AGLheight', waypoint.get('altitude', 30.0))) or 30.0
        )
        for waypoint in waypoints
    )
    return round(total / len(waypoints), 2)


def append_mission_config(document, payload):
    mission_config = ET.SubElement(document, qname(WPML_NS, 'missionConfig'))
    mission = payload.get('mission_config', {})
    takeoff_ref_point = payload.get('takeoff_ref_point', {})

    add_text(mission_config, WPML_NS, 'flyToWaylineMode', mission.get('flyToWaylineMode', 'safely'))
    add_text(mission_config, WPML_NS, 'finishAction', mission.get('finishAction', 'goHome'))
    add_text(mission_config, WPML_NS, 'exitOnRCLost', mission.get('exitOnRCLost', 'executeLostAction'))
    add_text(mission_config, WPML_NS, 'executeRCLostAction', mission.get('executeRCLostAction', 'goBack'))
    add_text(mission_config, WPML_NS, 'takeOffSecurityHeight', mission.get('takeOffSecurityHeight', 20.0))
    add_text(mission_config, WPML_NS, 'globalTransitionalSpeed', clamp_speed(mission.get('globalTransitionalSpeed', 7.0)))

    drone_info = ET.SubElement(mission_config, qname(WPML_NS, 'droneInfo'))
    add_text(drone_info, WPML_NS, 'droneEnumValue', 77)
    add_text(drone_info, WPML_NS, 'droneSubEnumValue', 1)

    payload_info = ET.SubElement(mission_config, qname(WPML_NS, 'payloadInfo'))
    add_text(payload_info, WPML_NS, 'payloadEnumValue', 66)
    add_text(payload_info, WPML_NS, 'payloadPositionIndex', 0)

    add_text(
        mission_config,
        WPML_NS,
        'takeOffRefPoint',
        f"{takeoff_ref_point.get('latitude', 0)},{takeoff_ref_point.get('longitude', 0)},{takeoff_ref_point.get('altitude', 0)}",
    )
    add_text(
        mission_config,
        WPML_NS,
        'takeOffRefPointAGLHeight',
        payload.get('takeoff_ref_point_agl_height', 0),
    )


def append_waypoint(folder, waypoint, index, waypoint_speed):
    relative_height = waypoint.get('relativeHeight', waypoint.get('AGLheight', waypoint['altitude']))

    placemark = ET.SubElement(folder, qname(KML_NS, 'Placemark'))
    name = ET.SubElement(placemark, qname(KML_NS, 'name'))
    name.text = f'Waypoint {index + 1}'

    point = ET.SubElement(placemark, qname(KML_NS, 'Point'))
    coordinates = ET.SubElement(point, qname(KML_NS, 'coordinates'))
    coordinates.text = f"{waypoint['longitude']},{waypoint['latitude']}"

    add_text(placemark, WPML_NS, 'index', index)
    add_text(placemark, WPML_NS, 'ellipsoidHeight', waypoint.get('altitude', relative_height))
    add_text(placemark, WPML_NS, 'height', relative_height)
    add_text(placemark, WPML_NS, 'useGlobalHeight', 0)
    add_text(placemark, WPML_NS, 'waypointSpeed', waypoint_speed)
    add_text(placemark, WPML_NS, 'useGlobalSpeed', 0)
    add_text(placemark, WPML_NS, 'useGlobalHeadingParam', 0)
    add_text(placemark, WPML_NS, 'useGlobalTurnParam', 0)
    add_text(placemark, WPML_NS, 'useStraightLine', 1)

    heading_param = ET.SubElement(placemark, qname(WPML_NS, 'waypointHeadingParam'))
    add_text(heading_param, WPML_NS, 'waypointHeadingMode', waypoint.get('heading_mode', 'followWayline'))
    add_text(heading_param, WPML_NS, 'waypointHeadingAngle', waypoint.get('direction', 0))
    add_text(heading_param, WPML_NS, 'waypointHeadingPoiIndex', 0)
    add_text(heading_param, WPML_NS, 'waypointHeadingPathMode', 'followBadArc')

    turn_param = ET.SubElement(placemark, qname(WPML_NS, 'waypointTurnParam'))
    add_text(turn_param, WPML_NS, 'waypointTurnMode', 'toPointAndStopWithDiscontinuityCurvature')
    add_text(turn_param, WPML_NS, 'waypointTurnDampingDist', 0)

    add_text(placemark, WPML_NS, 'gimbalPitchAngle', normalize_gimbal_pitch(waypoint.get('gimbal_pitch', -45.0)))


def build_template_kml(payload):
    task_name = payload.get('task_name') or 'Route'
    waypoints = payload.get('waypoints') or []
    mission = payload.get('mission_config', {})
    height_mode = payload.get('height_mode') or 'relativeToStartPoint'
    waypoint_speed = clamp_speed(mission.get('waypointSpeed', mission.get('autoFlightSpeed', 7.0)))

    root = ET.Element(qname(KML_NS, 'kml'))
    document = ET.SubElement(root, qname(KML_NS, 'Document'))

    name = ET.SubElement(document, qname(KML_NS, 'name'))
    name.text = task_name
    add_text(document, WPML_NS, 'author', 'Graduation Design')
    add_text(document, WPML_NS, 'createTime', int(time.time() * 1000))
    add_text(document, WPML_NS, 'updateTime', int(time.time() * 1000))

    append_mission_config(document, payload)

    folder = ET.SubElement(document, qname(KML_NS, 'Folder'))
    folder_name = ET.SubElement(folder, qname(KML_NS, 'name'))
    folder_name.text = task_name
    add_text(folder, WPML_NS, 'templateType', 'waypoint')
    add_text(folder, WPML_NS, 'templateId', 0)

    coordinate_sys = ET.SubElement(folder, qname(WPML_NS, 'waylineCoordinateSysParam'))
    add_text(coordinate_sys, WPML_NS, 'coordinateMode', 'WGS84')
    add_text(coordinate_sys, WPML_NS, 'heightMode', height_mode)
    add_text(coordinate_sys, WPML_NS, 'positioningType', 'GPS')

    add_text(folder, WPML_NS, 'autoFlightSpeed', waypoint_speed)
    add_text(folder, WPML_NS, 'globalHeight', payload.get('global_height', compute_global_height(waypoints)))
    add_text(folder, WPML_NS, 'gimbalPitchMode', 'usePointSetting')
    add_text(folder, WPML_NS, 'globalWaypointTurnMode', 'toPointAndStopWithDiscontinuityCurvature')
    add_text(folder, WPML_NS, 'globalUseStraightLine', 1)

    for index, waypoint in enumerate(waypoints):
        append_waypoint(folder, waypoint, index, waypoint_speed)

    return pretty_xml(root)


def main():
    if len(sys.argv) < 4:
        raise SystemExit('Usage: generate_template_kml.py <input_json> <output_kml> <task_name>')

    input_file = sys.argv[1]
    output_file = sys.argv[2]

    with open(input_file, 'r', encoding='utf-8') as file:
        payload = json.load(file)

    content = build_template_kml(payload)

    with open(output_file, 'wb') as file:
        file.write(content)


if __name__ == '__main__':
    main()
